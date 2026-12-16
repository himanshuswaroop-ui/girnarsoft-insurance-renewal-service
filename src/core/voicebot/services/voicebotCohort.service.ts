import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import path from "path";
import * as xlsx from "xlsx";
import { Logger } from "winston";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { IAuthenticatedUser } from "src/core/users/interfaces/IUsers";
import documentServiceUpload from "src/lib/documentServiceUtility.lib";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { HealthRenewalLmsApiService } from "src/core/common/services/healthRenewalLmsApi.service";
import { UlmsService } from "src/core/common/services/ulms.service";
import { IVoiceBotCohortData } from "../interfaces/voicebot.interface";
import { VoiceBotCohortRepository } from "../repositories/voicebotCohort.repository";

@Injectable()
export class VoiceBotCohortService {
    constructor(
        private readonly voiceBotCohortRepository: VoiceBotCohortRepository,
        private readonly healthRenewalLmsApiService: HealthRenewalLmsApiService,
        private readonly ulmsService: UlmsService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly requiredColumns = ["request_id"];

    async upload(file: Express.Multer.File, user: IAuthenticatedUser, product: string) {
        try {
            if (!file) {
                throw ResponseFormatter.getFormattedError("VBCOH001", MessageConstants.FILE_NOT_FOUND);
            }
            if (!user || !user.user) {
                throw ResponseFormatter.getFormattedError("VBCOH004", MessageConstants.AUTHENTICATION_FAILED);
            }
            const fileExtension = path.extname(file.originalname);
            if (fileExtension !== ".xlsx" && fileExtension !== ".xls") {
                throw ResponseFormatter.getFormattedError("VBCOH002", MessageConstants.INCORRECT_FILE_FORMAT);
            }

            await this.saveSheetData(file, user, product);
            return Promise.resolve({
                success: true,
                message: "Upload Success",
            });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("VBCOH003", MessageConstants.INTERNAL_ERROR, ""));
        }
    }

    async saveSheetData(file: Express.Multer.File, user: IAuthenticatedUser, product: string) {
        try {
            const preparedData: IVoiceBotCohortData[] = await this.validateAndSaveSheetData(file, user, product);
            const chunkSize = Constants.VOICEBOT_CONSTANTS.COHORT_SHEET_SAVING_LIMIT;
            for (let j = 0; j < preparedData.length; j += chunkSize) {
                try {
                    const chunk = preparedData.slice(j, j + chunkSize);
                    await this.voiceBotCohortRepository.createMany(chunk);
                } catch (e) {
                    continue;
                }
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("VBCOH006", MessageConstants.INTERNAL_ERROR, ""));
        }
    }

    async validateAndSaveSheetData(file: Express.Multer.File, user: IAuthenticatedUser, product: string) {
        try {
            const workbook = xlsx.read(file.buffer, { type: "buffer" });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            const sheetData = xlsx.utils.sheet_to_json<Record<string, any>>(sheet);
            let rowData: string[] = xlsx.utils.sheet_to_json(sheet, { header: 1 })[0] as string[];

            rowData = rowData.map((header) => (typeof header === "string" ? header.trim() : header));
            const expectedHeaders = this.requiredColumns;
            const headersExist = expectedHeaders.every((header) => rowData.includes(header));
            if (!headersExist) {
                throw ResponseFormatter.getFormattedError(
                    "VBCOH007",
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

            const preparedData: IVoiceBotCohortData[] = await this.prepareSheetData(
                normalizedSheetData,
                file,
                user,
                product,
            );
            return preparedData;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VBCOH005", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async prepareSheetData(sheetData: any, file: Express.Multer.File, user: IAuthenticatedUser, product: string) {
        try {
            const rows = sheetData.slice(0);
            const docId = await documentServiceUpload(file);
            const uploadedBy = user.user;

            const map = new Map<number, IVoiceBotCohortData>();

            for (const item of rows) {
                try {
                    const rawRequestId = item[this.requiredColumns[0]];
                    if (rawRequestId === undefined || rawRequestId === null || rawRequestId === "") continue;

                    const requestId =
                        typeof rawRequestId === "number" ? rawRequestId : Number(String(rawRequestId).trim());
                    if (!Number.isFinite(requestId)) continue;

                    // Keep first occurrence
                    if (map.has(requestId)) continue;

                    map.set(requestId, {
                        product: product,
                        request_id: requestId,
                        uploaded_by: uploadedBy,
                        doc_id: docId,
                        status: Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.UNPROCESSED,
                        retry_count: Constants.VOICEBOT_CONSTANTS.COHORT_INITIAL_RETRY_COUNT,
                        message: "Uploaded",
                    });
                } catch (err) {
                    this.logger.error("VoiceBotCohort ~ prepareSheetData ~ err:", err);
                    continue;
                }
            }

            return Array.from(map.values());
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VBCOH009", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async healthVoicebotCohort() {
        try {
            const batchSize = Constants.VOICEBOT_CONSTANTS.COHORT_BATCH_LIMIT;
            const cohortDocs = await this.voiceBotCohortRepository.findUnprocessedBatchAndMarkInProgress(
                "health",
                batchSize,
                Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.UNPROCESSED,
                Constants.VOICEBOT_CONSTANTS.COHORT_RETRY_LIMIT,
                Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.IN_PROGRESS,
            );
            if (!cohortDocs || cohortDocs.length === 0) {
                return Promise.resolve({
                    success: true,
                    message: "No unprocessed cohort documents found",
                });
            }

            await Promise.allSettled(
                cohortDocs.map(async (doc) => {
                    const requestId = doc.request_id;
                    if (!requestId) return;
                    try {
                        const apiResponse = await this.healthRenewalLmsApiService.processVoiceobotLeadInHealthLms(
                            Constants.MODULE_NAMES.VOICEBOT,
                            String(requestId),
                            { itms_id: requestId },
                        );
                        const apiData: any = apiResponse;
                        const responseStatus = apiData?.data?.status;
                        const responseMessage = apiData?.data?.message;

                        if (!responseStatus) {
                            await this.voiceBotCohortRepository.updateStatusByRequestId(
                                requestId,
                                "health",
                                Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.FAILED,
                                responseMessage,
                            );
                            return;
                        }
                        await this.voiceBotCohortRepository.updateStatusByRequestId(
                            requestId,
                            "health",
                            Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.PROCESSED,
                            responseMessage,
                        );
                    } catch (error) {
                        await this.voiceBotCohortRepository.updateStatusByRequestId(
                            requestId,
                            "health",
                            Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.UNPROCESSED,
                            "Something went wrong",
                        );
                    }
                }),
            );

            return Promise.resolve({
                success: true,
                message: "Cohort batch processed",
                data: {
                    healthCount: cohortDocs.length,
                },
            });
        } catch (err) {
            this.logger.error("VoiceBotCohort ~ healthVoicebotCohort ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("VBCOH013", MessageConstants.INTERNAL_ERROR, ""));
        }
    }

    async motorVoicebotCohort() {
        try {
            const batchSize = Constants.VOICEBOT_CONSTANTS.COHORT_BATCH_LIMIT;
            const cohortDocs = await this.voiceBotCohortRepository.findUnprocessedBatchAndMarkInProgress(
                "motor",
                batchSize,
                Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.UNPROCESSED,
                Constants.VOICEBOT_CONSTANTS.COHORT_RETRY_LIMIT,
                Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.IN_PROGRESS,
            );
            if (!cohortDocs || cohortDocs.length === 0) {
                return Promise.resolve({
                    success: true,
                    message: "No unprocessed cohort documents found",
                });
            }
            await Promise.allSettled(
                cohortDocs.map(async (doc) => {
                    const requestId = doc.request_id;
                    if (!requestId) return;
                    try {
                        const apiResponse = await this.ulmsService.processVoicebotLeadInMotorLms(
                            Constants.MODULE_NAMES.VOICEBOT,
                            String(requestId),
                            { itms_id: requestId },
                        );
                        const apiData: any = apiResponse;
                        const responseStatus = apiData?.payload?.status;
                        const responseMessage = apiData?.payload?.message;
                        if (!responseStatus) {
                            await this.voiceBotCohortRepository.updateStatusByRequestId(
                                requestId,
                                "motor",
                                Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.FAILED,
                                responseMessage,
                            );
                            return;
                        }
                        await this.voiceBotCohortRepository.updateStatusByRequestId(
                            requestId,
                            "motor",
                            Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.PROCESSED,
                            responseMessage,
                        );
                    } catch (error) {
                        await this.voiceBotCohortRepository.updateStatusByRequestId(
                            requestId,
                            "motor",
                            Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.UNPROCESSED,
                            "Retry",
                        );
                    }
                }),
            );

            return Promise.resolve({
                success: true,
                message: "Cohort batch processed",
                data: {
                    motorCount: cohortDocs.length,
                },
            });
        } catch (err) {
            this.logger.error("VoiceBotCohort ~ motorVoicebotCohort ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("VBCOH014", MessageConstants.INTERNAL_ERROR, ""));
        }
    }
}
