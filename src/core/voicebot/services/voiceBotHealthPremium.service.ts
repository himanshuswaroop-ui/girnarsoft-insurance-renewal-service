import { Inject, Injectable } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { IAuthenticatedUser } from "src/core/users/interfaces/IUsers";
import { VoiceBotHealthPremiumRepository } from "../repositories/voicebotHealthPremium.repository";
import { IVoiceBotHealthPremiumData } from "../interfaces/voicebot.interface";
import path from "path";
import * as xlsx from "xlsx";
import documentServiceUpload from "src/lib/documentServiceUtility.lib";
import { GetHealthPremiumDataDto } from "../dto/voicebot.dto";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { IHealthLeadDoc } from "src/core/healthLead/interfaces/healthLead.interface";
import { HealthQuoteEngineService } from "src/core/common/services/HealthQuoteEngine.service";
import MasterService from "src/core/common/services/master.service";
import moment from "moment";

@Injectable()
export class VoiceBotHealthLeadService {
    constructor(
        private readonly voicebotHealthPremiumRepository: VoiceBotHealthPremiumRepository,
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly quotesService: HealthQuoteEngineService,
        private readonly masterService: MasterService,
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
            const preparedData: IVoiceBotHealthPremiumData[] = await this.validateAndSaveSheetData(file, user);
            const chunkSize = 200;
            for (let j = 0; j < preparedData.length; j += chunkSize) {
                try {
                    const chunk = preparedData.slice(j, j + chunkSize);
                    await this.voicebotHealthPremiumRepository.createMany(chunk);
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

            const preparedData: IVoiceBotHealthPremiumData[] = await this.prepareSheetData(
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
            const insertArray: IVoiceBotHealthPremiumData[] = [];
            const rows = sheetData.slice(0);
            const docId = await documentServiceUpload(file);
            const uploadedBy = user.user;

            for (const item of rows) {
                try {
                    console.log(item);
                    const itmsTicketId = item[this.requiredColumns[0]];
                    if (!itmsTicketId) continue;
                    const premiumAmount = item[this.requiredColumns[1]];
                    const prepareData: IVoiceBotHealthPremiumData = {
                        itms_ticket_id: itmsTicketId,
                        premium_amount: premiumAmount,
                        uploaded_by: uploadedBy,
                        doc_id: docId,
                    };
                    insertArray.push(prepareData);
                } catch (err) {
                    this.logger.error("VoiceBot ~ create ~ err:", err);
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

    async getSelectQuoteForRenewalLead(leadData: IHealthLeadDoc) {
        try {
            const tenure = String(leadData.order?.order_details?.[1]?.policy_term) ?? "";

            const selectQuoteRequest: any = {
                insurer_id: leadData.order?.order_details?.[1]?.insured_id ?? "",
                plan_id: leadData.order?.order_details?.[1]?.plan_id ?? "",
                previous_policy_number: leadData.previous_policy_details?.policy_number ?? "",
                dob: leadData.proposer_details?.dob ? moment(leadData.proposer_details.dob).format("YYYY-MM-DD") : "",
                tenure,
                sum_insured: String(leadData.order?.order_details?.[1]?.sum_insured) ?? "",
                insured_type: leadData.visit_details?.insured_member ?? "",
                source: leadData.creationData?.source ?? "",
                sub_source: leadData.creationData?.sub_source ?? "",
                medium: leadData.creationData?.medium ?? "",
                business_type: "renewal",
                max_age_child: leadData.visit_details?.max_age_child ?? "",
                lead_id: leadData.lmw_mongo_id ?? "",
            };
            const quoteData = await this.quotesService.getHealthRenewalQuotes(selectQuoteRequest);

            const premiumData = quoteData?.data?.response?.premium_details?.premium_list?.[tenure] ?? "";
            if (!premiumData) {
                return { success: false, premiumData: null };
            } else {
                return { success: true, premiumData };
            }
        } catch (error) {
            return { success: false, premiumData: null };
        }
    }

    async getIsRenewalIntegrated(leadData: IHealthLeadDoc): Promise<boolean> {
        try {
            const insurerSlug = leadData?.order?.order_details?.[1]?.insurer_slug;
            const planId = Number(leadData?.order?.order_details?.[1]?.plan_id);

            if (!insurerSlug || !planId || planId === 0) {
                return false;
            }

            const masterServiceResponse = await this.masterService.getInsurerMasterOccupationRelations(
                insurerSlug,
                planId,
                "insurer",
                String(leadData.itms_ticket_id || ""),
            );

            if (masterServiceResponse?.data) {
                const isRenewalIntegrated =
                    masterServiceResponse.data[insurerSlug]?.[planId]?.insurers?.[0]?.planData?.[0]
                        ?.isRenewalIntegrated;
                return isRenewalIntegrated === 1;
            }

            return false;
        } catch (error) {
            this.logger.error("VoiceBot ~ getIsRenewalIntegrated ~ error:", error);
            return false;
        }
    }

    async processLeadData(
        leadData: IHealthLeadDoc,
        itms_ticket_id?: string | number,
    ): Promise<{
        success: boolean;
        premium: number;
        tenure: number;
        previous_policy_number: string;
        online_integration: boolean;
    }> {
        let isRenewalIntegrated = false;

        try {
            // 1️⃣ Check renewal integration from master API
            isRenewalIntegrated = await this.getIsRenewalIntegrated(leadData);
            // 2️⃣ If renewal is integrated, try quote API
            if (isRenewalIntegrated) {
                const response = await this.getSelectQuoteForRenewalLead(leadData);
                if (response.success && response.premiumData) {
                    return {
                        success: true,
                        premium: Number(response.premiumData.total_premium),
                        tenure: leadData.order?.order_details?.[1]?.policy_term ?? 0,
                        previous_policy_number: leadData.previous_policy_details?.policy_number ?? "",
                        online_integration: isRenewalIntegrated,
                    };
                }
            }

            // 3️⃣ Repository fallback (single place, clean)
            const ticketId = leadData?.itms_ticket_id;
            const reqData = await this.voicebotHealthPremiumRepository.findOne({ itms_ticket_id: ticketId });
            if (reqData && reqData?.premium_amount) {
                return {
                    success: true,
                    premium: reqData.premium_amount,
                    tenure: leadData.order?.order_details?.[1]?.policy_term ?? 0,
                    previous_policy_number: leadData.previous_policy_details?.policy_number ?? "",
                    online_integration: isRenewalIntegrated,
                };
            }

            // 4️⃣ rn_parsed_premium fallback from health lead
            if (leadData?.rn_parsed_premium) {
                const firstPremium = leadData.rn_parsed_premium[1];
                const parsedPremium = Number(firstPremium);
                if (firstPremium && !isNaN(parsedPremium) && parsedPremium > 0) {
                    return {
                        success: true,
                        premium: parsedPremium,
                        tenure: leadData.order?.order_details?.[1]?.policy_term ?? 0,
                        previous_policy_number: leadData.previous_policy_details?.policy_number ?? "",
                        online_integration: isRenewalIntegrated,
                    };
                }
            }

            // 6️⃣ Nothing worked → business failure
            return {
                success: false,
                premium: 0,
                tenure: 0,
                previous_policy_number: "",
                online_integration: isRenewalIntegrated,
            };
        } catch (error) {
            // 7️⃣ System-level failure (no retries here)
            this.logger.error("VoiceBot ~ processLeadData ~ unexpected error", {
                error,
                itms_ticket_id: itms_ticket_id || leadData?.itms_ticket_id,
            });

            return {
                success: false,
                premium: 0,
                tenure: 0,
                previous_policy_number: "",
                online_integration: isRenewalIntegrated,
            };
        }
    }

    async getPremiumData(reqQuery: GetHealthPremiumDataDto) {
        try {
            if (reqQuery.lead_id) {
                const condition = { _id: reqQuery.lead_id };
                const leadData: IHealthLeadDoc = await this.healthLeadRepository.findOne(condition);
                if (leadData) {
                    const result = await this.processLeadData(leadData, reqQuery?.itms_ticket_id);
                    return Promise.resolve(result);
                }
            } else if (reqQuery.is_renewal_health_lms == 1 && reqQuery.itms_ticket_id) {
                const condition = { itms_ticket_id: reqQuery.itms_ticket_id };
                const leadData: IHealthLeadDoc = await this.healthLeadRepository.findOne(condition);
                if (leadData) {
                    const result = await this.processLeadData(leadData, reqQuery.itms_ticket_id);
                    return Promise.resolve(result);
                }
            }

            return Promise.resolve({
                success: false,
                premium: 0,
                tenure: 0,
                previous_policy_number: "",
                online_integration: false,
            });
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
