import moment = require("moment-timezone");
import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { Logger } from "winston";
import { PartnerBaseCommReqDto } from "../dto/partner-communication.dto";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { PartnerEmailRepository } from "../repositories/partner.email.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { Constants } from "src/config/constants/constants";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";
import { HealthLeadDocument } from "src/core/healthLead/schema/healthLead.schema";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { ArrayUtility } from "src/lib/arrayUtility.lib";
import { HealthLmwApiService } from "src/core/common/services/healthLmwApi.service";
import { EncryptionService } from "src/core/common/services/encryption.service";

@Injectable()
export class PartnerHealthCommunicationService {
    constructor(
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly partnerEmailRepository: PartnerEmailRepository,
        private readonly channelPartnerAPIService: ChannelPartnerAPIService,
        private readonly documentService: DocumentAPIService,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly healthLmwApiService: HealthLmwApiService,
        private readonly encryptionService: EncryptionService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async sendPartnerHealthRenewalBaseCommunication(productType: string, reqBody: PartnerBaseCommReqDto) {
        try {
            console.log(
                "PartnerHealthCommunicationService ~ sendPartnerHealthRenewalBaseCommunication ~ reqBody:",
                reqBody,
            );

            const [partnerInfo, baseLeadsData] = await Promise.all([
                this.getPartnerInfo(reqBody.dealer_id),
                this.getPartnerHealthBaesLeads(reqBody),
            ]);

            const includeCustomerContact = reqBody?.partner_email
                ? reqBody.partner_email.trim().toLowerCase() === partnerInfo.email.trim().toLowerCase()
                : true;

            if (baseLeadsData.length === 0) {
                return Promise.resolve({ status: 200, message: "No leads found." });
            }
            // Decrypt mobile numbers for each lead in baseLeadsData
            const decryptedBaseLeadsData = await this.getDecryptedHealthLeadsData(baseLeadsData, reqBody.dealer_id);

            const lmwMongoIds = decryptedBaseLeadsData.map((lead) => lead.lmw_mongo_id);
            const bookedLeads = await this.healthLmwApiService.getBookedLeads(
                Constants.MODULE_NAMES.COMMUNICATION,
                lmwMongoIds,
                reqBody.dealer_id.toString(),
            );

            const { csvData, counts } = this.getHealthBaseCsvAndCountData(
                bookedLeads,
                decryptedBaseLeadsData,
                reqBody,
                includeCustomerContact,
            );

            const fileName = `voice_${productType}_${reqBody.dealer_id}_base.xlsx`;
            const attachmentUrl = await this.prepareFileAndUploadToDocService(
                fileName,
                csvData,
                reqBody.dealer_id.toString(),
            );

            const configCondition = {
                config_name: Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_HEALTH_LMS_PARTNER_BASE,
                product_type: productType,
                status: 1,
            };
            if (reqBody.mail_type === "renewal_health_lms_partner_rn_bitly") {
                configCondition.config_name = Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_HEALTH_LMS_PARTNER_RN_BITLY;
            } else if (reqBody.mail_type === "renewal_health_voicebot_partner_base") {
                configCondition.config_name = Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_HEALTH_VOICEBOT_PARTNER_BASE;
            } else if (reqBody.mail_type === "renewal_health_voicebot_rn_bitly") {
                configCondition.config_name = Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_HEALTH_VOICEBOT_RN_BITLY;
            }
            const templateConfig: any = await this.communicationConfigRepository.findOne(configCondition);
            if (!templateConfig) {
                throw ResponseFormatter.getFormattedError("PHCM001", MessageConstants.NO_CONFIG_FOUND);
            }

            const entryObj = await this.createPartnerEmailEntry(
                productType,
                reqBody,
                attachmentUrl,
                counts,
                partnerInfo,
            );

            const partnerEmail = reqBody?.partner_email || partnerInfo.email;
            const emailDataObj = this.prepareCommDataObjWithUtm(entryObj, templateConfig);
            const subjectObj = this.prepareCommSubjectObj(entryObj, templateConfig);
            const emailCommData: IEmailCommunicationInterface = {
                template_name: templateConfig.config_value.template_name,
                template_variable: JSON.stringify(emailDataObj),
                to: JSON.stringify({
                    [partnerEmail]: partnerInfo.name,
                }),
                reference_type: productType,
                reference_id: reqBody.dealer_id.toString(),
            };

            if (!ValidationUtility.isEmpty(subjectObj)) {
                emailCommData.subject_variable = JSON.stringify(subjectObj);
            }
            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                { data: emailCommData },
                String(reqBody.dealer_id),
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                await this.partnerEmailRepository.findByIdAndUpdate(entryObj._id, {
                    stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.COMPLETED,
                });
                return Promise.resolve({ status: 200, message: "Partner Email sent successfully." });
            }
            await this.partnerEmailRepository.findByIdAndUpdate(entryObj._id, {
                stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.FAILED,
            });
            throw ResponseFormatter.getFormattedError(
                "PCS018",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error(
                "PartnerHealthCommunicationService ~ sendPartnerHealthRenewalBaseCommunication ~ err:",
                err,
            );
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PHCM002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getPartnerInfo(dealer_id: number) {
        try {
            const partnerData = await this.channelPartnerAPIService.getDealerDetailsV3(
                Constants.MODULE_NAMES.COMMUNICATION,
                { dealer_id: String(dealer_id) },
            );
            // call decryption service to decrypt the email
            const decryptObj = await this.encryptionService.getDecrypt({ email: partnerData.email }, String(dealer_id));
            // update the email if decrypted
            if (decryptObj?.email) {
                partnerData.email = decryptObj.email;
            }
            if (!ValidationUtility.isEmpty(partnerData)) {
                return Promise.resolve({
                    email: partnerData.email,
                    name: partnerData.name,
                    gcd_code: partnerData.gcd_code,
                });
            }
            throw ResponseFormatter.getFormattedError("PHCM003", MessageConstants.PARTNER_INFO_NOT_FOUND);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PHCM004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async createPartnerEmailEntry(
        productType: string,
        reqBody: PartnerBaseCommReqDto,
        attachmentUrl: string,
        counts: Record<string, number>,
        partnerInfo: Record<string, string>,
    ) {
        try {
            const dataObj = {
                dealer_id: reqBody.dealer_id,
                partner_name: partnerInfo.name,
                partner_email: partnerInfo.email,
                stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.PROCESSING,
                product_type: productType,
                startDate: reqBody.start_date,
                endDate: reqBody.end_date,
                frequency: reqBody.mail_type,
                timeRange: moment(reqBody.end_date).month(),
                health_policy_count: counts?.health_policy_count || 0,
                booked_count: counts?.booked_count || 0,
                attachment_link: attachmentUrl,
                attempts: 0,
                firstTrigger: moment().format("YYYY-MM-DD"),
                secondTrigger: moment().format("YYYY-MM-DD"),
                firstTrigged: true,
                secondTrigged: true,
                additionalObj: counts,
                gcd_code: partnerInfo.gcd_code,
            };
            const insertResp = await this.partnerEmailRepository.insertOneDoc(dataObj);

            return Promise.resolve(insertResp);
        } catch (err) {
            this.logger.error(" PartnerHealthCommunicationService ~ createPartnerEmailEntry ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PHCM005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareFileAndUploadToDocService(fileName: string, csvData: any[], uniq_identifier?: string) {
        try {
            const folderPath = Constants.DOWNLOAD_PATH;
            const options = {
                skipHeader: true,
            };
            const csvDataObj = {
                Table: csvData,
                Data: csvData,
            };
            await FileWriterUtilityService.generateCsv(csvDataObj, folderPath, fileName, options);
            const docUploadObj = {
                filePath: Constants.DOWNLOAD_PATH + fileName,
                fileName,
                fileExt: ".xlsx",
            };
            const documentId = await this.documentService.docServiceUpload(
                Constants.MODULE_NAMES.COMMUNICATION,
                docUploadObj,
                uniq_identifier,
            );
            const documentAccessToken = await this.documentService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.COMMUNICATION,
                documentId,
                uniq_identifier,
            );
            const attachmentUrl =
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                documentAccessToken;
            return attachmentUrl;
        } catch (err) {
            this.logger.error(" PartnerHealthCommunicationService ~ prepareFileAndUploadToDocService ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PHCM006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    private getHealthBaseCsvAndCountData(
        bookedLeads: string[],
        baseLeadsData: any[],
        reqData: PartnerBaseCommReqDto,
        includeCustomerContact = true,
    ) {
        const counts = {
            health_policy_count: baseLeadsData?.length,
            booked_count: bookedLeads?.length,
        };

        const csvHeaderObj: any = {
            customerName: "Customer Name",
            policyNumber: "Policy Number",
            insurerName: "Insurer Name",
            planName: "Plan Name",
            planType: "Plan Type",
            policyEndDate: "Policy End Date",
            sumAssured: "Sum Assured",
            tenure: "Tenure",
            status: "Status",
        };
        // Include customerNumber field only if emails match (or if no email provided)
        if (includeCustomerContact) {
            csvHeaderObj.customerNumber = "Customer Number";
        }

        if (
            reqData.mail_type === "renewal_health_lms_partner_rn_bitly" ||
            reqData.mail_type === "renewal_health_voicebot_rn_bitly"
        ) {
            csvHeaderObj.rnLink = "Renewal Notice Link";
            csvHeaderObj.bitlyUrl = "Renewal Payment Link";
        }

        const csvData = [csvHeaderObj];

        for (const lead of baseLeadsData) {
            const isRenewed = bookedLeads?.includes(lead.lmw_mongo_id);
            const statusValue = this.determineRenewalStatus(isRenewed, lead.previous_policy_details?.policy_end_date);

            const dataObj: any = {
                customerName: lead.proposer_details?.full_name || "",
                policyNumber: lead.previous_policy_details?.policy_number || "",
                insurerName: lead.order?.order_details?.[1]?.insurer_name || "",
                planName: lead.order?.order_details?.[1]?.plan || "",
                planType: lead.order?.order_details?.[1]?.type || "",
                policyEndDate: lead.previous_policy_details?.policy_end_date || "",
                sumAssured: lead.order?.order_details?.[1]?.sum_insured || "",
                tenure: lead.previous_policy_details?.policy_term || "",
                status: statusValue,
            };
            // Include customerNumber field only if emails match (or if no email provided)
            if (includeCustomerContact) {
                dataObj.customerNumber = lead.decrypted_mobile_number || "";
            }

            const fileName = lead.renewal_doc_url ? lead.renewal_doc_url.split("/").pop() : "";

            if (
                reqData.mail_type === "renewal_health_lms_partner_rn_bitly" ||
                reqData.mail_type === "renewal_health_voicebot_rn_bitly"
            ) {
                dataObj.bitlyUrl = lead.bitly_url ? lead.bitly_url : lead.insurerOfflineLink;
                dataObj.rnLink = fileName ? `${Constants.RN_DOWNLOAD_LINK}${fileName}` : "";
            }

            csvData.push(dataObj);
        }

        return { csvData, counts };
    }

    private prepareCommDataObjWithUtm(partnerDoc: any, template: ICommunicationConfig) {
        const dataObj = {};
        const templateConfigMap = template?.config_value?.template_variable_mapping;
        for (const key in templateConfigMap) {
            if (key === "pos_link") {
                dataObj[key] =
                    Constants.ROUTES.PUBLIC_ROUTE +
                    `/communication/v1/${partnerDoc.product_type}/partner-track-comm/${partnerDoc._id}`;
            } else if (key === "excel_sheet_url") {
                dataObj[key] =
                    Constants.ROUTES.PUBLIC_ROUTE +
                    `/communication/v1/${partnerDoc.product_type}/partner-track-comm/${partnerDoc._id}?sheetDownload=true`;
            } else if (key === "start_date") {
                dataObj[key] = partnerDoc.startDate ? moment(partnerDoc.startDate).format("DD/MM/YYYY") : "";
            } else if (key === "end_date") {
                dataObj[key] = partnerDoc.endDate ? moment(partnerDoc.endDate).format("DD/MM/YYYY") : "";
            } else if (Object.prototype.hasOwnProperty.call(templateConfigMap, key)) {
                const templateVal = templateConfigMap[key];
                dataObj[key] = ArrayUtility.getNestedValueFromObject(partnerDoc, templateVal) ?? "";
            }
        }
        return dataObj;
    }

    private async getPartnerHealthBaesLeads(data: PartnerBaseCommReqDto) {
        try {
            const { dealer_id, start_date, end_date, lmw_mongo_ids } = data;

            const condition = {
                "creationData.dealer_id": dealer_id,
            };

            if (start_date && end_date) {
                condition["previous_policy_details.policy_end_date"] = { $gte: start_date, $lte: end_date };
            }

            if (lmw_mongo_ids && lmw_mongo_ids.length) {
                condition["lmw_mongo_id"] = { $in: lmw_mongo_ids };
            }

            const projection = {
                "previous_policy_details.policy_number": 1,
                "proposer_details.full_name": 1,
                "proposer_details.mobile": 1,
                "previous_policy_details.policy_end_date": 1,
                "previous_policy_details.total_amount": 1,
                "order.order_details.1.insurer_name": 1,
                "order.order_details.1.plan": 1,
                "order.order_details.1.type": 1,
                "previous_policy_details.policy_term": 1,
                "order.order_details.1.sum_insured": 1,
                lmw_mongo_id: 1,
                renewal_doc_url: 1,
                bitly_url: 1,
                insurerOfflineLink: 1,
            };

            const leadsData = await this.healthLeadRepository.find(condition, projection);
            return leadsData;
        } catch (err) {
            this.logger.error("PartnerHealthCommunicationService ~ getPartnerHealthBaesLeads ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PHCM007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    /**
     * Decrypts mobile numbers in batches for all leads in baseLeadsData
     * @param baseLeadsData Array of health lead documents
     * @returns Array of leads with decrypted_mobile_number field added
     */
    private async getDecryptedHealthLeadsData(baseLeadsData: HealthLeadDocument[], dealerId: number) {
        try {
            if (!baseLeadsData || baseLeadsData.length === 0) {
                return baseLeadsData;
            }

            // Collect all encrypted mobile numbers with their lead indices
            const encryptedMobiles: { [key: string]: number[] } = {};
            const leadIndices: number[] = [];

            baseLeadsData.forEach((lead, index) => {
                if (lead.proposer_details?.mobile && !ValidationUtility.isMobile(lead.proposer_details.mobile)) {
                    const encryptedMobile = lead.proposer_details.mobile;
                    if (!encryptedMobiles[encryptedMobile]) {
                        encryptedMobiles[encryptedMobile] = [];
                    }
                    encryptedMobiles[encryptedMobile].push(index);
                    leadIndices.push(index);
                }
            });

            // If no encrypted mobile numbers found, return original data
            if (Object.keys(encryptedMobiles).length === 0) {
                return baseLeadsData.map((lead) => ({
                    ...lead.toObject(),
                    decrypted_mobile_number: lead.proposer_details?.mobile || null,
                }));
            }

            // Process in batches to avoid overwhelming the decryption service
            const batchSize = Constants.DECRYPTION_BATCH_SIZE;
            const uniqueEncryptedMobiles = Object.keys(encryptedMobiles);
            const decryptedResults: { [key: string]: string } = {};

            for (let i = 0; i < uniqueEncryptedMobiles.length; i += batchSize) {
                const batch = uniqueEncryptedMobiles.slice(i, i + batchSize);

                // Prepare decryption object for this batch
                const decryptObj: { [key: string]: string } = {};
                batch.forEach((encryptedMobile, batchIndex) => {
                    decryptObj[`mobile_${i + batchIndex}`] = encryptedMobile;
                });

                try {
                    // Decrypt the batch
                    const decryptedBatch = await this.encryptionService.getDecrypt(decryptObj, dealerId.toString());

                    // Map decrypted results back to original encrypted values
                    batch.forEach((encryptedMobile, batchIndex) => {
                        const decryptedKey = `mobile_${i + batchIndex}`;
                        if (decryptedBatch[decryptedKey]) {
                            decryptedResults[encryptedMobile] = decryptedBatch[decryptedKey];
                        }
                    });
                } catch (error) {
                    this.logger.error(`Error decrypting batch ${Math.floor(i / batchSize) + 1}:`, error);
                    // Continue with next batch even if one fails
                }
            }

            // Add decrypted_mobile_number field to each lead
            const result = baseLeadsData.map((lead, index) => {
                const decryptedMobile =
                    lead.proposer_details?.mobile && !ValidationUtility.isMobile(lead.proposer_details.mobile)
                        ? decryptedResults[lead.proposer_details.mobile] || lead.proposer_details.mobile
                        : lead.proposer_details?.mobile || null;

                return {
                    ...lead.toObject(),
                    decrypted_mobile_number: decryptedMobile,
                };
            });

            this.logger.info(
                `Successfully decrypted ${Object.keys(decryptedResults).length} mobile numbers out of ${
                    Object.keys(encryptedMobiles).length
                } encrypted numbers`,
            );
            return result;
        } catch (error) {
            this.logger.error("PartnerHealthCommunicationService ~ getDecryptedMobile ~ error:", error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PHCM008", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    /**
     * Determines the renewal status based on renewal status and policy end date
     * @param isRenewed Whether the lead has been renewed
     * @param policyEndDate The policy end date
     * @returns Status string: "Renewed", "Upcoming", "Grace Period", or "Lost"
     */
    private determineRenewalStatus(isRenewed: boolean, policyEndDate?: string): string {
        if (isRenewed) {
            return "Renewed";
        }

        if (!policyEndDate) {
            return "Lost";
        }

        const today = moment();
        const endDate = moment(policyEndDate);
        const daysUntilExpiry = endDate.diff(today, "days");

        if (daysUntilExpiry >= 0) {
            return "Upcoming";
        } else if (daysUntilExpiry >= Constants.HEALTH_GRACE_PERIOD_DAYS && daysUntilExpiry < 0) {
            return "Grace Period";
        } else {
            return "Lost";
        }
    }

    private prepareCommSubjectObj(partnerDoc: any, template: ICommunicationConfig) {
        const templateConfigMap = template?.config_value?.subject_variable_mapping;
        if (ValidationUtility.isEmpty(templateConfigMap)) {
            return "";
        }
        const subjectObj = {};
        for (const key in templateConfigMap) {
            if (key === "start_date") {
                subjectObj[key] = partnerDoc.startDate ? moment(partnerDoc.startDate).format("DD/MM/YYYY") : "";
            } else if (key === "end_date") {
                subjectObj[key] = partnerDoc.endDate ? moment(partnerDoc.endDate).format("DD/MM/YYYY") : "";
            }
        }
        return subjectObj;
    }
}
