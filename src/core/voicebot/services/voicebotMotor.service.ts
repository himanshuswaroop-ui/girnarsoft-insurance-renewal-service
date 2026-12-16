import { Inject, Injectable } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { IAuthenticatedUser } from "src/core/users/interfaces/IUsers";
import { VoiceBotMotorPremiumRepository } from "../repositories/voicebotMotorPremium.repository";
import { IVoiceBotMotorPremiumData } from "../interfaces/voicebot.interface";
import path from "path";
import * as xlsx from "xlsx";
import documentServiceUpload from "src/lib/documentServiceUtility.lib";
import { GetMotorPremiumDataDto } from "../dto/voicebot.dto";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { B2bMotorRenewalGetOnlinePremiumService } from "src/core/motorLead/services/b2bMotorRenewalGetOnlinePremium.service";
import { BrokerageServiceAPIService } from "src/core/common/services/brokerageServiceAPI.service";
import { ICheckInsurerIntegration } from "src/core/common/interfaces/IBrokerageServiceApi.interface";
import { Constants } from "src/config/constants/constants";

@Injectable()
export class VoiceBotMotorPremiumService {
    constructor(
        private readonly voicebotMotorPremiumRepository: VoiceBotMotorPremiumRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly b2bMotorRenewalGetOnlinePremiumService: B2bMotorRenewalGetOnlinePremiumService,
        private readonly brokerageServiceAPIService: BrokerageServiceAPIService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly requiredColumns = ["itms_ticket_id", "premium"];

    async upload(file: Express.Multer.File, user: IAuthenticatedUser) {
        try {
            if (!file) {
                throw ResponseFormatter.getFormattedError("VB1CC0001", MessageConstants.FILE_NOT_FOUND);
            }
            if (!user || !user.user) {
                throw ResponseFormatter.getFormattedError("VB1CC0004", MessageConstants.AUTHENTICATION_FAILED);
            }

            const fileExtension = path.extname(file.originalname);
            if (fileExtension !== ".xlsx" && fileExtension !== ".xls") {
                throw ResponseFormatter.getFormattedError("VB1CC0002", MessageConstants.INCORRECT_FILE_FORMAT);
            }

            await this.saveSheetData(file, user);
            return Promise.resolve({
                success: true,
                message: "Upload Success",
            });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VB1CC0003", MessageConstants.INTERNAL_ERROR, ""),
            );
        }
    }

    async saveSheetData(file: Express.Multer.File, user: IAuthenticatedUser) {
        try {
            const preparedData: IVoiceBotMotorPremiumData[] = await this.validateAndSaveSheetData(file, user);
            const chunkSize = 200;
            for (let j = 0; j < preparedData.length; j += chunkSize) {
                try {
                    const chunk = preparedData.slice(j, j + chunkSize);
                    await this.voicebotMotorPremiumRepository.createMany(chunk);
                } catch (e) {
                    continue;
                }
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VB1CC0006", MessageConstants.INTERNAL_ERROR, ""),
            );
        }
    }

    async validateAndSaveSheetData(file: Express.Multer.File, user: IAuthenticatedUser) {
        try {
            const workbook = xlsx.read(file.buffer, { type: "buffer" });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            const sheetData = xlsx.utils.sheet_to_json<Record<string, any>>(sheet);
            let rowData: string[] = xlsx.utils.sheet_to_json(sheet, { header: 1 })[0] as string[];

            rowData = rowData.map((header) => (typeof header === "string" ? header.trim() : header));
            console.log(rowData);
            const expectedHeaders = this.requiredColumns;
            const headersExist = expectedHeaders.every((header) => rowData.includes(header));
            if (!headersExist) {
                throw ResponseFormatter.getFormattedError(
                    "VB1CC0007",
                    MessageConstants.VALIDATION_ERROR + " Required Columns Not Found",
                );
            }
            const normalizedSheetData = sheetData.map((row) => {
                const normalizedRow: Record<string, any> = {};
                for (const key in row) {
                    if (Object.prototype.hasOwnProperty.call(row, key)) {
                        normalizedRow[key.trim()] = row[key];
                    }
                }
                return normalizedRow;
            });

            const preparedData: IVoiceBotMotorPremiumData[] = await this.prepareSheetData(
                normalizedSheetData,
                file,
                user,
            );
            return preparedData;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VB1CC0005", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async prepareSheetData(sheetData: any, file: Express.Multer.File, user: IAuthenticatedUser) {
        try {
            const insertArray: IVoiceBotMotorPremiumData[] = [];
            const rows = sheetData.slice(0);
            const docId = await documentServiceUpload(file);
            const uploadedBy = user.user;

            for (const item of rows) {
                try {
                    console.log(item);
                    const itmsTicketId = item[this.requiredColumns[0]];
                    if (!itmsTicketId) continue;
                    const premiumAmount = item[this.requiredColumns[1]];
                    const prepareData: IVoiceBotMotorPremiumData = {
                        itms_ticket_id: itmsTicketId,
                        premium_amount: premiumAmount,
                        uploaded_by: uploadedBy,
                        doc_id: docId,
                    };
                    insertArray.push(prepareData);
                } catch (err) {
                    this.logger.error("VoiceBotMotorPremium ~ create ~ err:", err);
                    continue;
                }
            }
            return insertArray;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "VB1CC0009",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async getPremiumData(reqQuery: GetMotorPremiumDataDto) {
        try {
            let online_integration = false;

            // Get lead document
            const leadDoc = await this.motorLeadRepository.findOne({
                _id: reqQuery.uniq_id,
            });

            const vehicleCategory = leadDoc?.vehicle_category;
            const vehicleType = vehicleCategory
                ? Constants.vehicleCategoryMapping[vehicleCategory.toLowerCase()]
                : null;
            const previousInsurerId = leadDoc?.previous_insurer_id;

            // Check insurer integration
            const checkInsurerIntegrationParams: ICheckInsurerIntegration = {
                previousInsurerId: previousInsurerId,
                vehicleType: vehicleType,
            };
            online_integration = await this.brokerageServiceAPIService.checkInsurerIntegration(
                checkInsurerIntegrationParams,
                reqQuery.uniq_id,
                Constants.MODULE_NAMES.VOICEBOT,
            );

            // Try online premium if integrated
            if (online_integration && reqQuery.lmw_mongo_id) {
                try {
                    const onlinePremiumData = (await this.b2bMotorRenewalGetOnlinePremiumService.getOnlinePremium(
                        reqQuery.lmw_mongo_id,
                    )) as any;

                    const premium = onlinePremiumData?.premiumResponse?.premium;
                    if (premium && premium !== "0") {
                        return {
                            success: true,
                            premium: premium,
                            itms_ticket_id: reqQuery.itms_ticket_id,
                            online_integration: online_integration,
                        };
                    }
                } catch (error) {
                    this.logger.error("VoiceBotMotorPremium ~ getPremiumData ~ online premium failed", error);
                }
            }

            // Fallback to offline check
            try {
                const reqData = await this.voicebotMotorPremiumRepository.findOne({
                    itms_ticket_id: reqQuery.itms_ticket_id,
                });

                if (reqData?.premium_amount) {
                    return {
                        success: true,
                        premium: reqData.premium_amount,
                        itms_ticket_id: reqQuery.itms_ticket_id,
                        online_integration: online_integration,
                    };
                }
            } catch (error) {
                // Log repository error but continue to final fallback
                this.logger.error("VoiceBotMotorPremium ~ getPremiumData ~ Offline check failed");
            }

            // Final fallback
            return {
                success: false,
                premium: 0,
                itms_ticket_id: reqQuery.itms_ticket_id,
                online_integration: online_integration,
            };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "VB1CC0008",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }
}
