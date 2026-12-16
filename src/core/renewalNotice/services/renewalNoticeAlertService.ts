import { Inject, Injectable } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { RenewalNoticeAlertRepository } from "../repositories/renewalNoticeAlert.repository";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import { Constants } from "src/config/constants/constants";
import { RenewalNoticeDocument } from "../schema/renewalNoticeModule.schema";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { ICommunicationRenewalNoticeAlert } from "src/core/common/interfaces/IConfig";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { RenewalNoticeSheetDocument } from "../schema/renewalNoticeSheetUploader.schema";
import { IRnAlertData } from "../interfaces/renewalNoticeModule.interface";
import moment from "moment";
import { RenewalNoticeRepository } from "../repositories/renewalNoticeModule.repository";
import { RenewalNoticeSheetUploaderRepository } from "../repositories/renewalNoticeSheetUploader.repository";
import { RenewalNoticeAlertDocument } from "../schema/renewalNoticeAlert.schema";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";

@Injectable()
export class RenewalNoticeAlertService {
    constructor(
        private readonly renewalNoticeAlertRepository: RenewalNoticeAlertRepository,
        private configRepository: ConfigRepository,
        private readonly documentService: DocumentAPIService,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
        private readonly renewalNoticeSheetUploaderRepository: RenewalNoticeSheetUploaderRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async processFailedNotices() {
        try {
            const failedRecords = await this.findFailedRecords();
            if ("message" in failedRecords) {
                console.log(failedRecords.message);
                return failedRecords;
            }
            const failedRecordsFileDetails = await this.generateFailedRecordsExcel(
                failedRecords.master,
                failedRecords.sheet,
                1,
            );

            const docUploadObj = {
                filePath: failedRecordsFileDetails.path,
                fileName: failedRecordsFileDetails.fileName,
                fileExt: ".xlsx",
            };

            const { documentAccessToken, documentId } = await this.uploadDocAndGenerateAccessToken(docUploadObj);
            const attachmentUrl =
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                documentAccessToken;

            const docIds = [documentId];

            // creating a new doc in renewal_notice_alert collection
            const createdRecord = await this.prepareAndSaveRnAlertData(
                docIds,
                failedRecordsFileDetails.failed_ids_rn,
                failedRecordsFileDetails.failed_ids_sheet,
                1,
                0,
            );

            const response = await this.prepareDataAndSendEmail(
                attachmentUrl,
                "escalation_level_1",
                failedRecordsFileDetails.failedDataDoc,
            );
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async findFailedRecords() {
        try {
            const failedRecordsFromMasterUploader: RenewalNoticeDocument[] = await this.findFailedNoticesFromMaster();
            const failedRecordsFromSheetUploader: RenewalNoticeSheetDocument[] =
                await this.findFailedNoticesFromSheet();

            if (failedRecordsFromMasterUploader.length === 0 && failedRecordsFromSheetUploader.length === 0) {
                console.log("No renewal notices failed today.");
                return {
                    message: "No renewal notice failed today",
                    status: 200,
                };
            }
            const failedRecords = {
                master: failedRecordsFromMasterUploader,
                sheet: failedRecordsFromSheetUploader,
            };

            return failedRecords;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async uploadDocAndGenerateAccessToken(docUploadObj: any) {
        try {
            const documentId = await this.documentService.docServiceUpload(
                Constants.MODULE_NAMES.RENEWAL_NOTICE_ALERT,
                docUploadObj,
                "",
            );
            const documentAccessToken = await this.documentService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.RENEWAL_NOTICE_ALERT,
                documentId,
                "",
            );
            return { documentAccessToken, documentId };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareDataAndSendEmail(attachmentUrl: string, escalation_level: string, failedDataDoc: any) {
        try {
            const sendEmailObject = await this.createEmailObject(escalation_level);
            const configName = Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_NOTICE_ALERTS;
            const templateData: ICommunicationRenewalNoticeAlert = await this.fetchTemplates("", configName);

            const emailDataObj = this.prepareDataObj(templateData, failedDataDoc);
            const subjectDataObj = { day: failedDataDoc.failed_since };

            const response = this.sendEmail(
                templateData,
                emailDataObj,
                "",
                sendEmailObject,
                subjectDataObj,
                attachmentUrl,
            );
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareCsvData(
        failedRnData: (RenewalNoticeDocument | RenewalNoticeSheetDocument)[] = [],
        failureCountMap: Record<string, number> = {},
    ) {
        try {
            const conditions = {
                config_name: Constants.DB_CONFIG_KEYS.RENEWAL_NOTICE_ACTIONABLE,
            };
            const [configData]: any = await this.configRepository.find(conditions);
            if (!configData || !configData.config_value) {
                throw new Error("Missing configuration data for actionable errors.");
            }

            const headers = this.getCsvHeaders();
            const csvData: any[] = [headers];

            let techActionableCount = 0;
            let businessActionableCount = 0;
            const failedIds: string[] = [];

            for (const rnData of failedRnData) {
                const failureDetails = this.getFailureDetails(rnData);
                const actionableType = this.getActionableType(rnData, configData.config_value);

                if (actionableType === "Tech") {
                    techActionableCount++;
                } else {
                    businessActionableCount++;
                }

                // Count failures by error reason
                const errorReason = this.getErrorReason(rnData);
                failureCountMap[errorReason] = (failureCountMap[errorReason] || 0) + 1;

                const dataObj = {
                    ...failureDetails,
                    expiryMonth: rnData?.rn_month,
                    business_type: rnData?.business_type === 1 ? "Motor" : "Health",
                    actionable: actionableType,
                    insurerName: rnData?.insurer_name || "N/A",
                    regNumber: rnData?.registration_number || "N/A",
                };

                csvData.push(dataObj);
                failedIds.push(rnData._id);
            }

            return { csvData, failedIds, techActionableCount, businessActionableCount };
        } catch (err) {
            console.error("Error in prepareCsvData:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RNAS005: CSV_DATA_PREPARATION_FAILED",
                    MessageConstants.INTERNAL_ERROR,
                    err.message || JSON.stringify(err),
                ),
            );
        }
    }

    private getCsvHeaders() {
        return {
            mongodb_id: "Mongodb Id",
            itmsTicketId: "ITMS Id",
            insurerName: "Insurer Name",
            policyNumber: "Policy Number",
            regNumber: "Registration Number",
            type_of_failure: "Type of Failure",
            filename: "Filename",
            parentFilename: "Parent Filename",
            parent_file_type: "Parent File Type",
            expiryMonth: "Expiry Month",
            business_type: "LOB",
            error_msg: "Failure Reason",
            actionable: "Actionable",
            RnLink: "RN Link",
        };
    }

    private getFailureDetails(rnData: RenewalNoticeDocument | RenewalNoticeSheetDocument) {
        // Default values
        let failureType = "Single File";
        let parentFileType = "N/A";
        let parentFilename = "N/A";
        let filename = "N/A";
        let errorMsg = "N/A";
        let rnLink = "N/A";
        let policyNumber = rnData?.policy_number || "N/A";
        let itmsTicketId = "N/A";

        if ("file_name" in rnData && rnData.file_name) {
            filename = rnData.file_name;
            rnLink = `${Constants.RN_DOWNLOAD_LINK}${rnData.formatted_file_name}`;
            errorMsg = MessageConstants.RENEWAL_NOTICE_ERROR[rnData.error_code];
            policyNumber = rnData?.policy_number || rnData?.sheet_policy_number || "N/A";
            itmsTicketId = rnData?.itms_ticket_id || "N/A";
        }
        // failed RNs from  sheet file
        if ("sheet_name" in rnData && rnData.sheet_name) {
            parentFileType = "Sheet File";
            parentFilename = rnData.sheet_name;

            //failed from RN_sheet_uploader
            if ("error_message" in rnData && rnData.error_message) {
                errorMsg = rnData.error_message;
                rnLink = rnData.insurer_rn_link;
            }
        }
        // failed RNs from merged file
        else if ("parent_file_name" in rnData && rnData.parent_file_name) {
            parentFileType = "Merged File";
            parentFilename = rnData.parent_file_name;
            rnLink = `${Constants.RN_DOWNLOAD_LINK}${rnData.file_name}`;
        }

        //for failed merged file (whole file gets failed)
        if (
            "error_code" in rnData &&
            rnData.error_code === "RN_18" &&
            !("parent_file_name" in rnData && rnData.parent_file_name)
        ) {
            failureType = "Merged File";
        }

        return {
            type_of_failure: failureType,
            filename,
            parentFilename,
            parent_file_type: parentFileType,
            error_msg: errorMsg,
            RnLink: rnLink,
            mongodb_id: String(rnData._id),
            policyNumber,
            itmsTicketId,
        };
    }

    private getActionableType(rnData: RenewalNoticeDocument | RenewalNoticeSheetDocument, configValue: any): string {
        if ("error_code" in rnData && rnData.error_code) {
            return configValue[rnData.error_code] || "N/A";
        }
        return "Tech";
    }

    private async sendEmail(
        templateConfig: ICommunicationRenewalNoticeAlert,
        emailDataObj: any,
        uniqId: string,
        sentTo: any,
        subjectDataObj: any,
        url: string,
    ) {
        try {
            const emailCommData: IEmailCommunicationInterface = {
                template_name: templateConfig?.config_value.template_name,
                template_variable: JSON.stringify(emailDataObj),
                subject_variable: JSON.stringify(subjectDataObj),
                to: JSON.stringify(sentTo.to),
                cc: JSON.stringify(sentTo.cc),
                attachment_path: JSON.stringify({ "Failed Renewal Notices.xlsx": url }),
                custom_attachment_name: true,
            };

            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.RENEWAL_NOTICE_ALERT,
                { data: emailCommData },
                "",
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                return { message: "Email sent successfully.", status: 200 };
            }
            throw ResponseFormatter.getFormattedError(
                "RNAS006",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("RenewalNoticeCommunicationProducerService ~ pushCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareDataObj(templateData: ICommunicationRenewalNoticeAlert, failedDataDoc: any) {
        try {
            const dataObj = {};
            const templateConfigMap = templateData?.config_value?.template_variable_mapping;
            for (const key in templateConfigMap) {
                if (key === "url") continue;
                const templateVal = templateConfigMap[key];
                dataObj[key] = failedDataDoc[templateVal] ?? "";
            }
            return dataObj;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async fetchTemplates(productType: string, configName: string) {
        try {
            const conditionObj = { config_name: configName, product_type: productType, status: 1 };
            const template = await this.communicationConfigRepository.findOne(conditionObj);
            if (!ValidationUtility.isEmpty(template)) {
                return Promise.resolve(template);
            }
            throw ResponseFormatter.getFormattedError("RNAS009", MessageConstants.NO_DATA_FOUND);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("RNAS010", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    private async createEmailObject(escalation_level: string) {
        try {
            const conditions = {
                config_name: Constants.DB_CONFIG_KEYS.RENEWAL_NOTICE_ALERTS_EMAIL,
            };
            const [configData]: any = await this.configRepository.find(conditions);
            const emails = configData?.config_value?.[escalation_level]?.to || [];
            const ccEmails = configData?.config_value?.[escalation_level]?.cc || [];
            const sendEmailObject = {};
            const sendCCEmailObject = {};
            for (const email of emails) {
                sendEmailObject[email] = "";
            }
            for (const ccemail of ccEmails) {
                sendCCEmailObject[ccemail] = "";
            }

            const combinedEmailObject = {
                to: sendEmailObject,
                cc: sendCCEmailObject,
            };
            return combinedEmailObject;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS0011", MessageConstants.INTERNAL_ERROR, err),
            );
        }
    }

    private async prepareAndSaveRnAlertData(
        document_ids: string[],
        failed_ids_rn: string[],
        failed_ids_sheet: string[],
        escalation_level: number,
        resolved: number,
    ) {
        try {
            const prepareData: IRnAlertData = {
                date: new Date(),
                doc_ids: document_ids,
                failed_ids_rn: failed_ids_rn,
                failed_ids_sheet: failed_ids_sheet,
                escalation_level: escalation_level,
                resolved: resolved,
            };

            const resp = await this.renewalNoticeAlertRepository.createOne(prepareData);
            return resp;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS0012", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async findFailedNoticesFromMaster() {
        try {
            const startOfYesterday = moment().subtract(1, "days").startOf("day");
            const endOfYesterday = moment().subtract(1, "days").endOf("day");

            const conditionObj = {
                createdAt: { $gte: startOfYesterday, $lte: endOfYesterday },
                $nor: [{ cron_code: { $in: [5, -1] } }, { cron_code: 7, status: 1 }],
                retry: 4,
                $or: [{ error_msg: { $exists: true } }, { error_code: { $exists: true } }],
            };

            const records = await this.renewalNoticeRepository.find(conditionObj);
            return records;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS013", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async findFailedNoticesFromSheet() {
        try {
            const startOfYesterday = moment().subtract(1, "days").startOf("day");
            const endOfYesterday = moment().subtract(1, "days").endOf("day");

            const findConditionObj = {
                createdAt: { $gte: startOfYesterday, $lte: endOfYesterday },
                status: 2,
            };

            const records = await this.renewalNoticeSheetUploaderRepository.find(findConditionObj, {});
            return records;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAR014", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async generateFailedRecordsExcel(
        failedRecordsFromMaseterUploader: RenewalNoticeDocument[],
        failedRecordsFromSheetUploader: RenewalNoticeSheetDocument[],
        day: number,
    ) {
        try {
            // Create shared map to accumulate failure counts from both sources
            const failureCountMap: Record<string, number> = {};

            const failedRecordsMasterResult = await this.prepareCsvData(
                failedRecordsFromMaseterUploader,
                failureCountMap,
            );
            const failedRecordsSheetResult = await this.prepareCsvData(failedRecordsFromSheetUploader, failureCountMap);

            const mergedCsvData = [...failedRecordsMasterResult.csvData, ...failedRecordsSheetResult.csvData.slice(1)];

            const fileName = `${new Date().toISOString()}.xlsx`;
            const folderPath = Constants.DOWNLOAD_PATH;
            const options = {
                skipHeader: true,
            };

            const csvDataObj = {
                Data: mergedCsvData,
            };

            const tech_count =
                failedRecordsMasterResult.techActionableCount + failedRecordsSheetResult.techActionableCount;
            const business_count =
                failedRecordsMasterResult.businessActionableCount + failedRecordsSheetResult.businessActionableCount;

            // Generate HTML table from the shared failure count map
            const failureTableHtml = this.generateFailureTableHtml(failureCountMap);

            const failedDataDoc = {
                failed_since: day,
                total_tech_actionable: tech_count,
                total_business_actionable: business_count,
                failure_reason_table: failureTableHtml,
            };
            const path = await FileWriterUtilityService.generateCsv(csvDataObj, folderPath, fileName, options);
            return {
                path,
                fileName,
                failed_ids_rn: failedRecordsMasterResult.failedIds,
                failed_ids_sheet: failedRecordsSheetResult.failedIds,
                failedDataDoc,
            };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS015", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // escallation logics************************************************************

    async processEscalationRecords(days: number, escalation_level: number) {
        try {
            const unresolvedAlerts: RenewalNoticeAlertDocument[] = await this.getUnresolvedAlerts(
                days,
                escalation_level,
            );
            if (unresolvedAlerts.length === 0) {
                return Promise.resolve({
                    message: "Nothing to resolve",
                    status: 200,
                });
            }
            const previousDocIds = unresolvedAlerts[0].doc_ids || [];
            const docIds = [...previousDocIds];

            const failedRecords = await this.getFailedData(unresolvedAlerts);
            if ("message" in failedRecords) {
                console.log(failedRecords.message);
                return failedRecords.response;
            }

            const failedRecordsFileDetails = await this.generateFailedRecordsExcel(
                failedRecords.master,
                failedRecords.sheet,
                days,
            );

            const docUploadObj = {
                filePath: failedRecordsFileDetails.path,
                fileName: failedRecordsFileDetails.fileName,
                fileExt: ".xlsx",
            };

            const { documentAccessToken, documentId } = await this.uploadDocAndGenerateAccessToken(docUploadObj);
            const attachmentUrl =
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                documentAccessToken;

            docIds.push(documentId);
            //updating Rn alert document for resolved RNs
            const updatedRecord = await this.updateDataInDb(failedRecordsFileDetails, unresolvedAlerts, docIds);
            // console.log("updatedRecord", updatedRecord);

            // sending emails based on escallaiton level
            const response = await this.prepareDataAndSendEmail(
                attachmentUrl,
                `escalation_level_${escalation_level}`,
                failedRecordsFileDetails.failedDataDoc,
            );

            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS016", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getUnresolvedAlerts(days: number, escalation_level: number) {
        try {
            const startDay = moment().subtract(days, "days").startOf("day");
            const endDay = moment().subtract(days, "days").endOf("day");
            const conditionObj = {
                date: { $gte: startDay, $lte: endDay },
                escalation_level: escalation_level - 1,
                resolved: 0,
            };
            const unresolvedAlerts = await this.renewalNoticeAlertRepository.find(conditionObj);
            return unresolvedAlerts;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS017", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getMasterData(failed_rn_ids: string[]) {
        try {
            const chunkSize = 500;
            const failedRnDocs = [];

            for (let i = 0; i < failed_rn_ids.length; i += chunkSize) {
                const chunk = failed_rn_ids.slice(i, i + chunkSize);
                const conditionObj = {
                    _id: { $in: chunk },
                    $nor: [{ cron_code: { $in: [5, -1] } }, { cron_code: 7, status: 1 }],
                    retry: 4,
                };
                const chunkDocs = await this.renewalNoticeRepository.find(conditionObj);
                failedRnDocs.push(...chunkDocs);
            }

            return failedRnDocs;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS018", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getSheetData(failed_ids_sheet: string[]) {
        try {
            const chunkSize = 500;
            const failedRnDocs = [];

            for (let i = 0; i < failed_ids_sheet.length; i += chunkSize) {
                const chunk = failed_ids_sheet.slice(i, i + chunkSize);
                const conditionObj = {
                    _id: { $in: chunk },
                    status: { $eq: 2 },
                };
                const chunkDocs = await this.renewalNoticeSheetUploaderRepository.find(conditionObj, {});
                failedRnDocs.push(...chunkDocs);
            }

            return failedRnDocs;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS019", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getFailedData(unresolvedAlerts: RenewalNoticeAlertDocument[]) {
        try {
            const failedNoticesMaster: RenewalNoticeDocument[] = await this.getMasterData(
                unresolvedAlerts[0].failed_ids_rn,
            );
            const failedNoticesSheet: RenewalNoticeSheetDocument[] = await this.getSheetData(
                unresolvedAlerts[0].failed_ids_sheet,
            );

            if (failedNoticesMaster.length === 0 && failedNoticesSheet.length === 0) {
                const updates = {
                    failed_ids_sheet: [],
                    failed_ids_rn: [],
                    resolved: 1,
                };
                const response = await this.renewalNoticeAlertRepository.updateOne(unresolvedAlerts[0]._id, updates);
                console.log(response);
                return {
                    response,
                    message: "All failed renewal notices are resolved",
                    status: 200,
                };
            }
            const failedRecords = {
                master: failedNoticesMaster,
                sheet: failedNoticesSheet,
            };
            return failedRecords;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS020", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async updateDataInDb(failedRecordsFileDetails: any, unresolvedAlerts: any, docId: string[]) {
        try {
            const updates = {
                failed_ids_rn: failedRecordsFileDetails.failed_ids_rn,
                failed_ids_sheet: failedRecordsFileDetails.failed_ids_sheet,
                escalation_level: unresolvedAlerts[0].escalation_level + 1,
                doc_ids: docId,
            };
            const updatedRnewalAlertDoc = await this.renewalNoticeAlertRepository.updateOne(
                unresolvedAlerts[0]._id,
                updates,
            );
            return updatedRnewalAlertDoc;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAS021", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private getErrorReason(rnData: RenewalNoticeDocument | RenewalNoticeSheetDocument): string {
        // For master uploader records
        if ("error_code" in rnData && rnData.error_code) {
            return MessageConstants.RENEWAL_NOTICE_ERROR[rnData.error_code] || "Unknown Error";
        }
        // For sheet uploader records
        if ("error_message" in rnData && rnData.error_message) {
            return rnData.error_message;
        }
        // Fallback to error_msg if available
        if ("error_msg" in rnData && rnData.error_msg) {
            return rnData.error_msg;
        }
        return "Unknown Error";
    }

    private generateFailureTableHtml(failureCountMap: Record<string, number>): string {
        // Sort by count in descending order (highest count first)
        const sortedEntries = Object.entries(failureCountMap).sort(([_, countA], [__, countB]) => countB - countA);

        if (sortedEntries.length === 0) {
            return "";
        }

        // Generate HTML table
        let tableHtml = '<table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse;">';
        tableHtml += '<thead><tr style="background-color: #f2f2f2;"><th>Failure Reason</th><th>Count</th></tr></thead>';
        tableHtml += "<tbody>";

        for (const [errorReason, count] of sortedEntries) {
            // Escape HTML special characters in error reason
            const escapedErrorReason = errorReason
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#39;");

            tableHtml += `<tr><td>${escapedErrorReason}</td><td>${count}</td></tr>`;
        }

        tableHtml += "</tbody></table>";
        return tableHtml;
    }
}
