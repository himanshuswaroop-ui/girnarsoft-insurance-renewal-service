import { Inject, Injectable } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import { Constants } from "src/config/constants/constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { ICommunicationLeadPushAlert, ICommunicationRenewalNoticeAlert } from "src/core/common/interfaces/IConfig";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import moment from "moment";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MotorLeadDocument } from "src/core/motorLead/schema/motorLead.schema";
import { HealthLeadDocument } from "src/core/healthLead/schema/healthLead.schema";
import { ILeadPushAlertData } from "../interfaces/leadPushReport.interface";
import { LeadPushAlertRepository } from "../repositories/leadPushAlert.repository";
import { LeadPushAlertDocument } from "../schema/leadPushAlert.schema";

@Injectable()
export class LeadPushAlertService {
    constructor(
        private readonly leadPushAlertRepository: LeadPushAlertRepository,
        private configRepository: ConfigRepository,
        private readonly documentService: DocumentAPIService,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly motorLeadReporitory: MotorLeadRepository,
        private readonly healthLeadReporitory: HealthLeadRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async processFailedLeads(lob: string) {
        try {
            const failedRecords = await this.findFailedLeads(lob);

            if (failedRecords.length === 0) {
                console.log("No leads Failed Today.");
                return {
                    message: "No leads Failed Today.",
                    status: 200,
                };
            }
            const failedRecordsFileDetails = await this.generateFailedRecordsExcel(failedRecords, 1, lob);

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

            // creating a new doc in lead_push_alert collection
            const createdRecord = await this.prepareAndSaveLeadPushAlertData(
                documentId,
                lob,
                failedRecordsFileDetails.failed_lead_ids,
                1,
                0,
            );
            console.log("createdRecord", createdRecord);

            const response = await this.prepareDataAndSendEmail(
                attachmentUrl,
                "escalation_level_1",
                failedRecordsFileDetails.failedDataDoc,
                lob,
            );
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async findFailedLeads(lob: string) {
        try {
            let failedLeads;
            if (lob === Constants.PRODUCT_TYPE_MAPPING.motor) {
                failedLeads = await this.findFailedLeadsforMotor();
            } else if (lob === Constants.PRODUCT_TYPE_MAPPING.health) {
                failedLeads = await this.findFailedLeadsforHealth();
            }
            return failedLeads;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async uploadDocAndGenerateAccessToken(docUploadObj: any) {
        try {
            const documentId = await this.documentService.docServiceUpload(
                Constants.MODULE_NAMES.LEAD_PUSH_ALERT,
                docUploadObj,
                "",
            );
            const documentAccessToken = await this.documentService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.LEAD_PUSH_ALERT,
                documentId,
                "",
            );
            return { documentAccessToken, documentId };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareDataAndSendEmail(
        attachmentUrl: string,
        escalation_level: string,
        failedDataDoc: any,
        lob: string,
    ) {
        try {
            const sendEmailObject = await this.createEmailObject(escalation_level, lob);
            const configName = Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_LEAD_ALERTS;
            const templateData: ICommunicationLeadPushAlert = await this.fetchTemplates("", configName);

            const emailDataObj = this.prepareDataObj(templateData, failedDataDoc);
            const subjectDataObj = { days: failedDataDoc.failed_since };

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
                ResponseFormatter.getFormattedError("LPAS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareCsvData(failedLeads: (MotorLeadDocument | HealthLeadDocument)[], lob: string) {
        try {
            const conditions = {
                config_name: Constants.DB_CONFIG_KEYS.LEAD_PUSH_ACTIONABLE,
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

            for (const leadData of failedLeads) {
                const failureDetails = this.getFailureDetails(leadData, lob);
                const { reason_for_action, actionable } = this.getReasonForActionAndActionable(
                    leadData,
                    configData.config_value,
                );
                if (actionable === "Tech") {
                    techActionableCount++;
                } else {
                    businessActionableCount++;
                }

                const dataObj = {
                    ...failureDetails,
                    itms_id: leadData.itms_ticket_id,
                    actionable: actionable,
                    reason_for_action: reason_for_action,
                };

                csvData.push(dataObj);
                failedIds.push(leadData._id);
            }

            return { csvData, failedIds, techActionableCount, businessActionableCount };
        } catch (err) {
            console.error("Error in prepareCsvData:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "LPAS005: CSV_DATA_PREPARATION_FAILED",
                    MessageConstants.INTERNAL_ERROR,
                    err.message || JSON.stringify(err),
                ),
            );
        }
    }

    private getCsvHeaders() {
        return {
            itms_id: "ITMS ID",
            lead_expiry_date: "Lead Expiry Date",
            business_type: "Business Type",
            lob: "LOB",
            actionable: "Actionable",
            alert_type: "Alert Type",
            reason_for_action: "Reason for action",
        };
    }

    private getFailureDetails(leadData: MotorLeadDocument | HealthLeadDocument, lob: string) {
        let lead_expiry_date = "N/A";
        let alert_type = "N/A";
        let business_type = "UNKNOWN";

        if (lob === Constants.PRODUCT_TYPE_MAPPING.motor) {
            const motorLead = leadData as MotorLeadDocument;
            lead_expiry_date = motorLead.pyp_end_date;

            if (motorLead.sub_source === Constants.businessSource.FUSION) {
                business_type = Constants.businessSource.FUSION;
            } else if (motorLead.eligibleForLMS === true) {
                business_type = Constants.businessSource.B2C;
            } else {
                business_type = Constants.businessSource.B2B;
            }
        } else if (lob === Constants.PRODUCT_TYPE_MAPPING.health) {
            const healthLead = leadData as HealthLeadDocument;
            lead_expiry_date =
                healthLead.previous_policy_details?.policy_end_date ||
                healthLead.policy_details?.policy_end_date ||
                "N/A";

            const sub_source = healthLead.creationData?.sub_source;
            const lms_lead_id = healthLead.lms_lead_id;

            if (sub_source === Constants.businessSource.FUSION) {
                business_type = Constants.businessSource.FUSION;
            } else if (lms_lead_id !== undefined && lms_lead_id !== 0) {
                business_type = Constants.businessSource.B2C;
            } else {
                business_type = Constants.businessSource.B2B;
            }
        }

        if (leadData.status === Constants.LEAD_PUSH_STATUS.FAILED) {
            alert_type = "Failed at Renewal Service";
        } else if (leadData.status === Constants.LEAD_PUSH_STATUS.IN_PROGRESS) {
            alert_type = "In Progress at Renewal Service";
        }

        return {
            lead_expiry_date,
            lob,
            alert_type,
            business_type,
        };
    }

    private getReasonForActionAndActionable(
        leadData: MotorLeadDocument | HealthLeadDocument,
        configValue: Record<string, string>,
    ): { reason_for_action: string; actionable: string } {
        let reason_for_action = leadData.errorMsg?.trim() || "N/A";
        let actionable = "Tech";

        if (leadData.error_code && configValue?.[leadData.error_code]) {
            actionable = configValue[leadData.error_code];
            reason_for_action = MessageConstants.LEAD_PUSH_ERROR[leadData.error_code];
        }

        // Special override for manufacturing date errors
        if (leadData.error_code === "MLLMWS009" && this.isManufacturingDateError(leadData.stageError)) {
            reason_for_action = "Manufacturing date is incorrect";
            actionable = "Business";
        }

        return { reason_for_action, actionable };
    }

    private isManufacturingDateError(stageError: string) {
        try {
            const parsedError = JSON.parse(stageError);
            const detail = parsedError?.detail;

            if (detail) {
                const parsedDetail = typeof detail === "string" ? JSON.parse(detail) : detail;
                const errorMessage = JSON.stringify(parsedDetail);

                return errorMessage.includes("manufacturing_date") && errorMessage.includes("Cast to date failed");
            }
        } catch (err) {
            return err;
        }
        return false;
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
            const emailCommData = {
                template_name: templateConfig?.config_value.template_name,
                template_variable: JSON.stringify(emailDataObj),
                subject_variable: JSON.stringify(subjectDataObj),
                to: JSON.stringify(sentTo.to),
                cc: JSON.stringify(sentTo.cc),
                attachment_path: JSON.stringify({ "Failed leads.xlsx": url }),
                custom_attachment_name: true,
            };

            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.LEAD_PUSH_ALERT,
                { data: emailCommData },
                "",
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                return { message: "Email sent successfully.", status: 200 };
            }
            throw ResponseFormatter.getFormattedError(
                "LPAS006",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("LeadPushCommunicationProducerService ~ pushCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareDataObj(templateData: ICommunicationLeadPushAlert, failedDataDoc: any) {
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
                ResponseFormatter.getFormattedError("LPAS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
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
            throw ResponseFormatter.getFormattedError("LPAS009", MessageConstants.NO_DATA_FOUND);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("LPAS010", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    private async createEmailObject(escalation_level: string, lob: string) {
        try {
            const conditions = {
                config_name: Constants.DB_CONFIG_KEYS.LEAD_PUSH_ALERTS_EMAIL,
            };
            const [configData]: any = await this.configRepository.find(conditions);
            const emails = configData?.config_value?.[escalation_level]?.to?.[lob] || [];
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
            return Promise.reject(ResponseFormatter.getFormattedError("LPAS011", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    private async prepareAndSaveLeadPushAlertData(
        document_id: string,
        business_type: string,
        failed_ids_rn: string[],
        escalation_level: number,
        resolved: number,
    ) {
        try {
            const prepareData: ILeadPushAlertData = {
                date: new Date(),
                doc_id: document_id,
                product_type: business_type,
                failed_lead_ids: failed_ids_rn,
                escalation_level: escalation_level,
                resolved: resolved,
            };

            const resp = await this.leadPushAlertRepository.createOne(prepareData);
            return resp;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async findFailedLeadsforMotor() {
        try {
            const startOfYesterday = moment().subtract(1, "days").startOf("day");
            const endOfYesterday = moment().subtract(1, "days").endOf("day");
            //should  we apply projection to get less data

            const conditionObj: any = {
                createdAt: { $gte: startOfYesterday, $lte: endOfYesterday },
                status: { $in: [Constants.LEAD_PUSH_STATUS.FAILED, Constants.LEAD_PUSH_STATUS.IN_PROGRESS] },
            };
            const records = await this.motorLeadReporitory.find(conditionObj);
            return records;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS014", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async findFailedLeadsforHealth() {
        try {
            const startOfYesterday = moment().subtract(1, "days").startOf("day");
            const endOfYesterday = moment().subtract(1, "days").endOf("day");
            //should  we apply projection to get less data

            const conditionObj: any = {
                createdAt: { $gte: startOfYesterday, $lte: endOfYesterday },
                status: { $in: [Constants.LEAD_PUSH_STATUS.FAILED, Constants.LEAD_PUSH_STATUS.IN_PROGRESS] },
            };
            const projectionObj: any = {
                _id: 1,
                previous_policy_details: 1,
                creationData: 1,
                lms_lead_id: 1,
                status: 1,
                errorMsg: 1,
                error_code: 1,
                stageError: 1,
                itms_ticket_id: 1,
                policy_details: 1,
            };
            const records = await this.healthLeadReporitory.find(conditionObj, projectionObj);
            return records;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS014", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async generateFailedRecordsExcel(
        failedLeads: (MotorLeadDocument | HealthLeadDocument)[],
        days: number,
        lob: string,
    ) {
        try {
            const failedLeadRecords = await this.prepareCsvData(failedLeads, lob);

            const fileName = `${new Date().toISOString()}.xlsx`;
            const folderPath = Constants.DOWNLOAD_PATH;
            const options = {
                skipHeader: true,
            };

            const csvDataObj = {
                Table: failedLeadRecords.csvData,
                Data: failedLeadRecords.csvData,
            };

            const failedDataDoc = {
                failed_since: days,
                business_type: lob,
                total_tech_actionable: failedLeadRecords.techActionableCount,
                total_business_actionable: failedLeadRecords.businessActionableCount,
            };
            const path = await FileWriterUtilityService.generateCsv(csvDataObj, folderPath, fileName, options);
            return {
                path,
                fileName,
                failed_lead_ids: failedLeadRecords.failedIds,
                failedDataDoc,
            };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS015", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // escallation logics************************************************************

    async processEscalationRecords(days: number, escalation_level: number, lob: string) {
        try {
            const unresolvedAlerts: LeadPushAlertDocument[] = await this.getUnresolvedAlerts(
                days,
                escalation_level,
                lob,
            );
            if (unresolvedAlerts.length === 0) {
                return Promise.resolve({
                    message: "Nothing to resolve",
                    status: 200,
                });
            }

            const failedRecords = await this.getFailedData(unresolvedAlerts, lob);
            if ("message" in failedRecords) {
                console.log(failedRecords.message);
                return failedRecords.response;
            }

            const failedRecordsFileDetails = await this.generateFailedRecordsExcel(failedRecords, days, lob);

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

            //updating leadPush alert document for resolved leads
            const updatedRecord = await this.updateDataInDb(failedRecordsFileDetails, unresolvedAlerts);
            console.log("updatedRecord", updatedRecord);

            // sending emails based on escallaiton level
            const response = await this.prepareDataAndSendEmail(
                attachmentUrl,
                `escalation_level_${escalation_level}`,
                failedRecordsFileDetails.failedDataDoc,
                lob,
            );

            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS016", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getUnresolvedAlerts(days: number, escalation_level: number, lob: string) {
        try {
            const startDay = moment().subtract(days, "days").startOf("day");
            const endDay = moment().subtract(days, "days").endOf("day");
            const conditionObj = {
                date: { $gte: startDay, $lte: endDay },
                escalation_level: escalation_level - 1,
                product_type: lob,
                resolved: 0,
            };
            const unresolvedAlerts = await this.leadPushAlertRepository.find(conditionObj);
            return unresolvedAlerts;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS017", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getMasterData(failed_lead_ids: string[], lob: string) {
        try {
            const chunkSize = 500;
            const failedRnDocs = [];

            for (let i = 0; i < failed_lead_ids.length; i += chunkSize) {
                const chunk = failed_lead_ids.slice(i, i + chunkSize);
                const conditionObj = {
                    _id: { $in: chunk },
                    status: { $in: [Constants.LEAD_PUSH_STATUS.FAILED, Constants.LEAD_PUSH_STATUS.IN_PROGRESS] },
                };
                let chunkDocs;
                if (lob === Constants.PRODUCT_TYPE_MAPPING.motor) {
                    chunkDocs = await this.motorLeadReporitory.find(conditionObj);
                } else {
                    const projectionObj: any = {
                        _id: 1,
                        previous_policy_details: 1,
                        creationData: 1,
                        lms_lead_id: 1,
                        status: 1,
                        errorMsg: 1,
                        error_code: 1,
                        stageError: 1,
                        itms_ticket_id: 1,
                        policy_details: 1,
                    };
                    chunkDocs = await this.healthLeadReporitory.find(conditionObj, projectionObj);
                }
                failedRnDocs.push(...chunkDocs);
            }

            return failedRnDocs;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS018", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getFailedData(unresolvedAlerts: LeadPushAlertDocument[], lob: string) {
        try {
            const failedLeads: MotorLeadDocument[] = await this.getMasterData(unresolvedAlerts[0].failed_lead_ids, lob);

            if (failedLeads.length === 0) {
                const updates = {
                    failed_lead_ids: [],
                    resolved: 1,
                };
                const response = await this.leadPushAlertRepository.updateOne(unresolvedAlerts[0]._id, updates);
                console.log(response);
                return {
                    response,
                    message: "All failed leads are resolved",
                    status: 200,
                };
            }
            return failedLeads;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS020", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async updateDataInDb(failedRecordsFileDetails: any, unresolvedAlerts: any) {
        try {
            const updates = {
                failed_lead_ids: failedRecordsFileDetails.failed_lead_ids,
                escalation_level: unresolvedAlerts[0].escalation_level + 1,
            };
            const updatedRnewalAlertDoc = await this.leadPushAlertRepository.updateOne(
                unresolvedAlerts[0]._id,
                updates,
            );
            return updatedRnewalAlertDoc;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAS021", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
