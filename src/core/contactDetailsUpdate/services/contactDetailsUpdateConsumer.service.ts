import { Inject, Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { IContactDetailsUpdateDoc } from "../interfaces/contactDetailsUpdate.interface";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { IMotorLeadDoc } from "src/core/motorLead/interfaces/motorLead.interface";
import { ContactDetailsUpdateRepository } from "../repositories/contactDetailsUpdate.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { isEmail, isMobilePhone } from "class-validator";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { ICommunicationContactDetailsUpdate } from "src/core/common/interfaces/IConfig";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { ContactDetailsUpdateDocument } from "../schema/contactDetailsUpdate.schema";
import ItmsApiV1Service from "src/core/common/services/itmsV1ApiService";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import MotorLmsApiService from "src/core/common/services/motorLmsApi.service";
import { ContactDetailsSheetRepository } from "../repositories/contactDetailsSheet.repository";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import DialerAPIService from "src/core/common/services/dialerAPI.service";
import { UlmsService } from "src/core/common/services/ulms.service";

@Injectable()
export class ContactUpdateConsumerService {
    constructor(
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly documentService: DocumentAPIService,
        private readonly encryptionService: EncryptionService,
        private readonly contactDetailsUpdateRepository: ContactDetailsUpdateRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly itmsV1Service: ItmsApiV1Service,
        private readonly motorLmwApiService: MotorLmwApiService,
        private readonly motorLmsApiService: MotorLmsApiService,
        private readonly contactDetailsSheetRepository: ContactDetailsSheetRepository,
        private readonly itmsPmsApiService: ItmsPmsAPIService,
        private readonly dialerApiService: DialerAPIService,
        private readonly ulmsService: UlmsService,

        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async processConsumerData(contactUpdateData: IContactDetailsUpdateDoc) {
        let data: IContactDetailsUpdateDoc;
        const responseObj = {
            success: false,
            reQueue: false,
            responseData: contactUpdateData,
        };
        try {
            data = await this.checkLead(contactUpdateData);
            if (
                data?.status === Constants.CONTACT_UPDATE_STATUS.SUCCESS ||
                data?.status === Constants.CONTACT_UPDATE_STATUS.IN_PROGRESS
            ) {
                return Promise.resolve({
                    success: true,
                    reQueue: false,
                    responseData: data,
                });
            }
            data = await this.markedInProgress(data);
            await this.processContactUpdation(data);
            responseObj.success = true;
            responseObj.responseData = data;
            return Promise.resolve(responseObj);
        } catch (err) {
            if (err.code && err.message) {
                await this.updateLeadAndSaveError(data, err);
                return Promise.resolve(responseObj);
            }
            await this.updateLeadAndSaveError(
                data,
                ResponseFormatter.getFormattedError("CDUCS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
            return Promise.resolve(responseObj);
        } finally {
            if (
                data.status === Constants.CONTACT_UPDATE_STATUS.SUCCESS ||
                (data.status === Constants.CONTACT_UPDATE_STATUS.FAILED && data.retry >= 3)
            ) {
                const sheetData = await this.contactDetailsSheetRepository.updateOne(
                    { doc_id: data.doc_id },
                    { $inc: { processed_records: 1 } },
                );
                if (sheetData && sheetData.total_records === sheetData.processed_records && !sheetData.is_report_sent) {
                    this.sendEmailReport(data);
                    await this.contactDetailsSheetRepository.updateOne(
                        { doc_id: data.doc_id },
                        { is_report_sent: true },
                    );
                }
            }
        }
    }
    private validateContactDetails(contactNumber: string, email: string): { isValid: boolean; errorMsg?: string } {
        const errors: string[] = [];
        if (contactNumber && !ValidationUtility.isMobile(contactNumber)) {
            errors.push(MessageConstants.CONTACT_DETAILS_UPDATE_MESSAGE.MOBILE_FAILED);
        }
        if (email && !ValidationUtility.isEmail(email)) {
            errors.push(MessageConstants.CONTACT_DETAILS_UPDATE_MESSAGE.EMAIL_FAILED);
        }
        if (errors.length > 0) {
            return { isValid: false, errorMsg: errors.join(", ") };
        }
        return { isValid: true };
    }

    async markedInProgress(data: IContactDetailsUpdateDoc) {
        try {
            data.status = Constants.CONTACT_UPDATE_STATUS.IN_PROGRESS;
            const response = await this.contactDetailsUpdateRepository.updateById(data._id, {
                status: Constants.CONTACT_UPDATE_STATUS.IN_PROGRESS,
            });
            return data;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    async checkLead(data: IContactDetailsUpdateDoc) {
        try {
            const dbrecord = await this.contactDetailsUpdateRepository.findById(data._id);
            if (!dbrecord) return data; // No existing record found
            return dbrecord;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getLeadData(data: IContactDetailsUpdateDoc) {
        try {
            const itmsTicketId = Number(data.itms_id);
            if (!data.itms_id || Number.isNaN(itmsTicketId)) {
                throw ResponseFormatter.getFormattedError(
                    "CDUCS003",
                    MessageConstants.CONTACT_DETAILS_UPDATE_MESSAGE.INVALID_ITMS_ID,
                );
            }
            const projectObj = {
                _id: 1,
                mobile_number_decrypted: 1,
                customer_email_decrypted: 1,
                itms_ticket_id: 1,
                policy_end_date: 1,
                lmw_mongo_id: 1,
                eligibleForLMS: 1,
                ulms_lead_id: 1,
                lms_lead_id: 1,
            };
            const motorLeadDbRecord = await this.motorLeadRepository.find({ itms_ticket_id: itmsTicketId }, projectObj);
            if (!motorLeadDbRecord || motorLeadDbRecord.length === 0) {
                throw ResponseFormatter.getFormattedError("CDUCS003", MessageConstants.NO_DATA_FOUND);
            }

            const updateData = motorLeadDbRecord[0];

            data.previous_contact_number = updateData.mobile_number_decrypted;
            data.previous_email = updateData.customer_email_decrypted;
            data.exp_date = updateData.policy_end_date;
            data.lmw_mongo_id = updateData.lmw_mongo_id;
            data.motor_lead_id = updateData._id;
            data.lead_source = updateData.eligibleForLMS ? "B2C" : "B2B";
            data.ulms_lead_id = updateData.ulms_lead_id;
            data.lms_id = updateData.lms_lead_id;

            await this.contactDetailsUpdateRepository.updateById(data._id, {
                previous_contact_number: data.previous_contact_number,
                previous_email: data.previous_email,
                exp_date: data.exp_date,
                lmw_mongo_id: data.lmw_mongo_id,
                motor_lead_id: data.motor_lead_id,
                lead_source: data.lead_source,
                ulms_lead_id: data.ulms_lead_id,
                lms_id: data.lms_id,
            });
            return Promise.resolve(data);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processContactUpdation(data: IContactDetailsUpdateDoc) {
        try {
            switch (data.stage) {
                case 0: {
                    console.log("Updating data at Initial Stage : 0");
                    const validationResult = this.validateContactDetails(
                        data?.updated_contact_number,
                        data?.updated_email,
                    );
                    if (!validationResult.isValid) {
                        throw ResponseFormatter.getFormattedError("CDUCS005", validationResult.errorMsg);
                    }
                    data = await this.ecnryptEmailMobile(data);
                    data = await this.getLeadData(data);
                }
                // fallthrough
                case 1: {
                    console.log("Updating data at Renewal Serivce : 1");
                    const initalResponse = await this.updateAtRenewalService(data);
                }
                // fallthrough
                case 2: {
                    console.log("Updating data at ITMS: 2");
                    const masterServiceResp = await this.updateInITMS(data);
                }
                // fallthrough
                case 3: {
                    console.log("Updating data at LMW : 3");
                    const lmwResponse = await this.updateInLMW(data);
                }
                //fallthrough
                case 4: {
                    console.log("Updating data at LMS : 4 ");
                    if (data.lead_source === "B2C") {
                        await this.updateInLMS(data);
                    } else if (data.lead_source === "B2B") {
                        await this.updateAtULMS(data);
                    }
                }

                // fallthrough
                case 5: {
                    console.log("Updating data at Dialer : 5");
                    if (data.lead_source === "B2C") {
                        if (data.updated_contact_number) {
                            await this.updateAtDialer(data);
                        } else {
                            // for email-only-update : no dialer call needed, mark complete
                            data.status = Constants.CONTACT_UPDATE_STATUS.SUCCESS;
                            await this.contactDetailsUpdateRepository.updateById(data._id, { status: data.status });
                        }
                    } else if (data.lead_source === "B2B") {
                        // B2B skips dialer - ensure status is finalized if resuming at this stage
                        if (data.status !== Constants.CONTACT_UPDATE_STATUS.SUCCESS) {
                            data.status = Constants.CONTACT_UPDATE_STATUS.SUCCESS;
                            await this.contactDetailsUpdateRepository.updateById(data._id, { status: data.status });
                        }
                    }
                    // For B2B don't update on dialer
                }
            }
            return Promise.resolve({ status: true, message: "Contact details updated successfully" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    private async ecnryptEmailMobile(data: IContactDetailsUpdateDoc) {
        try {
            const encryptObj: any = {};

            if (data?.updated_contact_number && isMobilePhone(data?.updated_contact_number)) {
                encryptObj.mobile = data.updated_contact_number;
            }

            if (data?.updated_email && isEmail(data?.updated_email)) {
                encryptObj.email = data.updated_email;
            }

            if (Object.keys(encryptObj).length > 0) {
                const result = await this.encryptionService.getEncryptWithMasked(encryptObj, data._id);

                if (result?.mobile) {
                    data.encryptedMobile = result.mobile.encrypted;
                    data.masked_mobile = result.mobile.masked;
                }

                if (result?.email) {
                    data.encryptedEmail = result.email.encrypted;
                    data.masked_email = result.email.masked;
                }
            }

            await this.contactDetailsUpdateRepository.updateById(data._id, {
                encryptedMobile: data.encryptedMobile,
                encryptedEmail: data.encryptedEmail,
                masked_mobile: data.masked_mobile,
                masked_email: data.masked_email,
            });
            return data;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async updateAtRenewalService(data: IContactDetailsUpdateDoc) {
        try {
            data.stage = Constants.CONTACT_DETAILS_UPDATE_STAGES.RENEWAL_SERVICE.code;
            await this.contactDetailsUpdateRepository.updateById(data._id, {
                stage: data.stage,
            });
            const updateFields: Partial<IMotorLeadDoc> = {};

            if (!ValidationUtility.isEmpty(data.updated_contact_number)) {
                updateFields.mobile_number_decrypted = data.updated_contact_number;
                updateFields.mobile_number = data.encryptedMobile;
            }
            if (!ValidationUtility.isEmpty(data.updated_email)) {
                updateFields.customer_email_decrypted = data.updated_email;
                updateFields.customer_email = data.encryptedEmail;
            }
            if (Object.keys(updateFields).length > 0) {
                await this.motorLeadRepository.updateById(data.motor_lead_id, updateFields);
            }

            return Promise.resolve({ status: true, message: "Contact details updated successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }

            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async updateInITMS(data: IContactDetailsUpdateDoc) {
        try {
            data.stage = Constants.CONTACT_DETAILS_UPDATE_STAGES.ITMS.code;
            await this.contactDetailsUpdateRepository.updateById(data._id, {
                stage: data.stage,
            });

            const updatedData = {
                mobileNumberEncrypted: data.encryptedMobile,
                mobileDecrypted: data.updated_contact_number,
                emailEncrypted: data.encryptedEmail,
                emailDecrypted: data.updated_email,
            };
            const policyId = Number(data.itms_id);
            const reqBody: { mobile?: string; email?: string } = {};
            if (updatedData.mobileNumberEncrypted && updatedData.mobileDecrypted) {
                reqBody.mobile = updatedData.mobileNumberEncrypted;
            }
            if (updatedData.emailEncrypted && updatedData.emailDecrypted) {
                reqBody.email = updatedData.emailEncrypted;
            }
            if (!reqBody.mobile && !reqBody.email) {
                return Promise.resolve(true);
            }
            const response = await this.itmsPmsApiService.updateMotorLeadContact(
                Constants.MODULE_NAMES.CONTACT_DETAILS_UPDATE,
                policyId,
                reqBody,
                String(data.motor_lead_id),
            );
            return response;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS010", MessageConstants.ERROR_UPDATE_DETAILS_IN_ITMS, detail),
            );
        }
    }

    private async updateInLMW(data: IContactDetailsUpdateDoc) {
        try {
            data.stage = Constants.CONTACT_DETAILS_UPDATE_STAGES.LMW.code;
            await this.contactDetailsUpdateRepository.updateById(data._id, {
                stage: data.stage,
            });
            const updateBody: any = {
                lead_id: data.lmw_mongo_id,
                decrypted_pi: {},
            };

            if (data.encryptedMobile) {
                updateBody.mobile_number = data.encryptedMobile;
                updateBody.decrypted_pi.mobile_number = data.updated_contact_number;
            }

            if (data.encryptedEmail) {
                updateBody.customer_email = data.encryptedEmail;
                updateBody.decrypted_pi.customer_email = data.updated_email;
            }

            const lmwResponse = await this.motorLmwApiService.updateMobileEmail(updateBody, String(data.itms_id));
            return lmwResponse;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS011", MessageConstants.LMS_POS_LEADID_TAGGING_FAILED, detail),
            );
        }
    }

    private async updateInLMS(data: IContactDetailsUpdateDoc) {
        data.stage = Constants.CONTACT_DETAILS_UPDATE_STAGES.LMS.code;
        await this.contactDetailsUpdateRepository.updateById(data._id, {
            stage: data.stage,
        });
        const updateData = {
            lead_id: data.lms_id,
            isRenewalLead: true,
            customer_mobile: data.updated_contact_number,
            customer_email: data.updated_email,
        };
        try {
            const apiResponse = await this.motorLmsApiService.updateMobileEmail(updateData, String(data.lms_id));
            if (data.updated_contact_number) {
                data.update_contact_status = true;
            }
            if (data.updated_email) {
                data.update_email_status = true;
            }
            await this.contactDetailsUpdateRepository.updateById(data._id, {
                update_contact_status: data.update_contact_status,
                update_email_status: data.update_email_status,
            });
            return Promise.resolve(apiResponse);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS012", MessageConstants.LMS_API_UPDATE_FAILED, detail),
            );
        }
    }

    private async sendEmailReport(data: IContactDetailsUpdateDoc) {
        try {
            await this.prepareReportAndSendEmail(data.doc_id, data.uploaded_by, data.sheet_name);

            return Promise.resolve(true);
        } catch (err) {
            console.log(" error while sending mail ", err);
            return Promise.resolve(true);
        }
    }

    private async updateLeadAndSaveError(data: IContactDetailsUpdateDoc, error: any) {
        try {
            data.errorMsg = JSON.stringify(error);
            data.retry = data.retry + 1;
            data.status = Constants.CONTACT_UPDATE_STATUS.FAILED;

            if (data.updated_contact_number) {
                data.update_contact_status = false; // failed to update mobile number
            }

            if (data.updated_email) {
                data.update_email_status = false;
            }

            await this.contactDetailsUpdateRepository.updateById(data._id, {
                errorMsg: data.errorMsg,
                retry: data.retry,
                status: data.status,
                update_contact_status: data.update_contact_status,
                update_email_status: data.update_email_status,
            });

            return Promise.resolve(true);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS014", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async prepareReportAndSendEmail(document_id: string, sentTo: string, sheet_name: string) {
        try {
            const processedRecords = await this.contactDetailsUpdateRepository.find({ doc_id: document_id });
            const processedRecordsFileDetails = await this.generateRecordsExcel(processedRecords);

            const docUploadObj = {
                filePath: processedRecordsFileDetails.path,
                fileName: processedRecordsFileDetails.fileName,
                fileExt: ".xlsx",
            };

            const { documentAccessToken, documentId } = await this.uploadDocAndGenerateAccessToken(docUploadObj);
            const attachmentUrl =
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                documentAccessToken;

            const response = await this.prepareDataAndSendEmail(attachmentUrl, sentTo, sheet_name);

            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS015", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async generateRecordsExcel(processedData: ContactDetailsUpdateDocument[]) {
        try {
            const csvData = await this.prepareCsvData(processedData);

            const fileName = `${new Date().toISOString()}.xlsx`;
            const folderPath = Constants.DOWNLOAD_PATH;
            const options = {
                skipHeader: true,
            };
            const csvDataObj = {
                Data: csvData,
            };
            const path = await FileWriterUtilityService.generateCsv(csvDataObj, folderPath, fileName, options);
            return {
                path,
                fileName,
            };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS016", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareCsvData(processedData: any[]) {
        try {
            const headers = this.getCsvHeaders();
            const csvData: any[] = [headers];

            for (const leadData of processedData) {
                const failureDetails = this.getFailureDetails(leadData);
                const dataObj = {
                    ...failureDetails,
                    itms_ticket_id: leadData.itms_id,
                    mobile_number: leadData.updated_contact_number,
                    email: leadData.updated_email,
                    source: leadData.lead_source || "N/A",
                };
                csvData.push(dataObj);
            }

            return csvData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS017", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private getCsvHeaders() {
        return {
            itms_ticket_id: "ITMS Ticket ID",
            mobile_number: "Uploaded Mobile Number",
            email: "Uploaded Email Address",
            source: "Source",
            mobile_status: "Mobile Number Status",
            email_status: "Email Address Status",
            dialer_status: "Dialer Status",
            failure_reason: "Failure Reason",
        };
    }

    private getFailureDetails(data: any) {
        const defaultMessage = "N/A";
        let failure_reason = defaultMessage;

        const isContactUpdateSuccess = data.update_contact_status === Boolean(Constants.CONTACT_UPDATE_STATUS.SUCCESS);
        const isEmailUpdateSuccess = data.update_email_status === Boolean(Constants.CONTACT_UPDATE_STATUS.SUCCESS);

        const mobile_status =
            data.update_contact_status == null ? defaultMessage : isContactUpdateSuccess ? "SUCCESS" : "FAILED";

        const email_status =
            data.update_email_status == null ? defaultMessage : isEmailUpdateSuccess ? "SUCCESS" : "FAILED";

        const dialer_status = data.lead_source === "B2B" ? "NA" : data.dialer_status ?? defaultMessage;

        if (data.status === Constants.CONTACT_UPDATE_STATUS.FAILED) {
            let parsedErrorMessage = defaultMessage;

            try {
                const parsedError = JSON.parse(data?.errorMsg || "{}");
                parsedErrorMessage = parsedError?.message || defaultMessage;
            } catch {
                console.log("Error parsing errorMsg");
            }
            failure_reason = parsedErrorMessage;

            //if not failed at 0th stage
            const stageLabelMap: Record<number, string> = {
                [Constants.CONTACT_DETAILS_UPDATE_STAGES.RENEWAL_SERVICE.code]: "Renewal Service",
                [Constants.CONTACT_DETAILS_UPDATE_STAGES.ITMS.code]: "ITMS",
                [Constants.CONTACT_DETAILS_UPDATE_STAGES.LMW.code]: "LMW",
                [Constants.CONTACT_DETAILS_UPDATE_STAGES.LMS.code]: "LMS",
                [Constants.CONTACT_DETAILS_UPDATE_STAGES.DIALER.code]: "Dialer",
            };

            const stageLabel = stageLabelMap[data.stage];
            if (stageLabel) {
                failure_reason = `Failed to update contact details at ${stageLabel}`;
            }
        }

        return {
            mobile_status,
            email_status,
            dialer_status,
            failure_reason,
        };
    }

    private async uploadDocAndGenerateAccessToken(docUploadObj: any) {
        try {
            const documentId = await this.documentService.docServiceUpload(
                Constants.MODULE_NAMES.CONTACT_DETAILS_UPDATE,
                docUploadObj,
                "",
            );
            const documentAccessToken = await this.documentService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.CONTACT_DETAILS_UPDATE,
                documentId,
                "",
            );
            return { documentAccessToken, documentId };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS018", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareDataAndSendEmail(attachmentUrl: string, sentTo: string, sheet_name: string) {
        try {
            const configName = Constants.COMMUNICATION_CONFIG_NAME.CONTACT_DETAILS_UPDATE;
            const templateConfig: ICommunicationContactDetailsUpdate = await this.fetchTemplates("", configName);

            const fileName = sheet_name.replace(/\.xlsx|\.csv/gi, "");
            const emailCommData = {
                template_name: templateConfig?.config_value.template_name,
                template_variable: "",
                to: JSON.stringify({
                    [sentTo]: "",
                }),
                attachment_path: JSON.stringify({ [`${fileName}_contact_uploaded.xlsx`]: attachmentUrl }),
                custom_attachment_name: true,
            };

            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.CONTACT_DETAILS_UPDATE,
                { data: emailCommData },
                "",
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                console.log(" email successfull");
                return { message: "Email sent successfully.", status: 200 };
            }
            throw ResponseFormatter.getFormattedError(
                "CDUCS019",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS020", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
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
            throw ResponseFormatter.getFormattedError("CDUCS021", MessageConstants.NO_DATA_FOUND);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS022", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async updateAtULMS(data: IContactDetailsUpdateDoc) {
        data.stage = Constants.CONTACT_DETAILS_UPDATE_STAGES.LMS.code;
        await this.contactDetailsUpdateRepository.updateById(data._id, { stage: data.stage });

        const body: any = { lead_id: data.ulms_lead_id };
        if (data.updated_contact_number) {
            body.mobile = data.encryptedMobile;
            body.mobile_mask = data.masked_mobile;
        }
        if (data.updated_email) {
            body.email = data.encryptedEmail;
            body.email_mask = data.masked_email;
        }

        try {
            const response = await this.ulmsService.updateLeadContact(
                Constants.MODULE_NAMES.CONTACT_DETAILS_UPDATE,
                body,
                String(data.ulms_lead_id),
            );
            if (data.updated_contact_number) data.update_contact_status = true;
            if (data.updated_email) data.update_email_status = true;
            data.status = Constants.CONTACT_UPDATE_STATUS.SUCCESS;
            await this.contactDetailsUpdateRepository.updateById(data._id, {
                update_contact_status: data.update_contact_status,
                update_email_status: data.update_email_status,
                status: data.status,
            });
            return response;
        } catch (error: any) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUCS013", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    private async updateAtDialer(data: IContactDetailsUpdateDoc) {
        data.stage = Constants.CONTACT_DETAILS_UPDATE_STAGES.DIALER.code;
        await this.contactDetailsUpdateRepository.updateById(data._id, { stage: data.stage });
        try {
            const response = await this.dialerApiService.updateLeadContact(
                Constants.MODULE_NAMES.CONTACT_DETAILS_UPDATE,
                data.lms_id,
                data.updated_contact_number,
                String(data.motor_lead_id),
            );
            data.dialer_status = response?.status === "true" ? "SUCCESS" : "FAILED";
        } catch {
            data.dialer_status = "FAILED";
        }
        data.status = Constants.CONTACT_UPDATE_STATUS.SUCCESS;
        await this.contactDetailsUpdateRepository.updateById(data._id, {
            dialer_status: data.dialer_status,
            status: data.status,
        });
        return Promise.resolve(true);
    }
}
