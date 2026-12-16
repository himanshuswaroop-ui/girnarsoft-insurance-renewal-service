import { Injectable, Inject } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";
import { Constants } from "src/config/constants/constants";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { CustomerRnBitlyReqDto, CommunicationType } from "../dto/customer-communication.dto";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { HealthLmwApiService } from "src/core/common/services/healthLmwApi.service";

@Injectable()
export class CustomerHealthCommunicationService {
    // This service is used for sending direct communication to customer for renewal notice and payment link for renewal health lms
    constructor(
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly utmTrackerService: UTMTrackerService,
        private readonly healthLmwApiService: HealthLmwApiService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async sendCustomerRnOrBitly(productType: string, requestData: CustomerRnBitlyReqDto) {
        try {
            this.logger.debug("CustomerHealthCommunicationService ~ sendCustomerRnOrBitly ~ requestData:", requestData);

            // Fetch lead data based on product type using itms_ticket_id
            const leadData = await this.fetchLeadDataByItmsTicketId(Number(requestData.prev_request_id));

            if (!leadData) {
                return Promise.reject(ResponseFormatter.getFormattedError("CHCS001", MessageConstants.NO_DATA_FOUND));
            }

            // Process single lead and send appropriate communication
            const result = await this.processCustomerCommunication(productType, leadData, requestData);

            return Promise.resolve({
                status: 200,
                data: {
                    success: result.success,
                    message: result.message,
                },
            });
        } catch (err) {
            this.logger.error("CustomerHealthCommunicationService ~ sendCustomerRnOrBitly ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CHCS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async fetchLeadDataByItmsTicketId(itmsTicketId: number) {
        try {
            const condition = { itms_ticket_id: itmsTicketId };
            const projection = {
                itms_ticket_id: 1,
                "previous_policy_details.policy_number": 1,
                "proposer_details.full_name": 1,
                "proposer_details.email": 1,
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

            const response = await this.healthLeadRepository.find(condition, projection, null, null, 1);
            return response[0];
        } catch (err) {
            this.logger.error("CustomerHealthCommunicationService ~ fetchHealthLeadsData ~ err:", err);
            throw err;
        }
    }

    private async processCustomerCommunication(productType: string, leadData: any, requestData: CustomerRnBitlyReqDto) {
        try {
            // Use email from request instead of lead data
            const customerEmail = requestData.customer_email;

            // Send communication based on sentType
            if (requestData.sentType === CommunicationType.RENEWAL_NOTICE) {
                if (!leadData.renewal_doc_url) {
                    throw new Error("Renewal document URL not found for this lead");
                }

                await this.sendRenewalNoticeToCustomer(productType, leadData, customerEmail);
                return {
                    success: true,
                    message: `Renewal notice sent to ${requestData.business_type} customer successfully`,
                };
            } else if (requestData.sentType === CommunicationType.BITLY_LINK) {
                const originalBitlyUrl = await this.fetchRenewalLeadBitlyUrl(leadData);
                if (!originalBitlyUrl) {
                    throw new Error("Bitly URL not found for this lead");
                }

                await this.sendBitlyLinkToCustomer(requestData, leadData, originalBitlyUrl);

                return {
                    success: true,
                    message: `Bitly link sent to ${requestData.business_type} customer successfully`,
                };
            } else if (requestData.sentType === CommunicationType.PAYMENT_LINK) {
                if (!requestData.payment_link_url) {
                    throw new Error("Payment link URL not found in request data");
                }

                await this.sendBitlyLinkToCustomer(requestData, leadData, requestData.payment_link_url);

                return {
                    success: true,
                    message: `Payment link sent to ${requestData.business_type} customer successfully`,
                };
            } else {
                throw new Error("Invalid communication type");
            }
        } catch (err) {
            this.logger.error(`Error processing communication for lead ${leadData.lmw_mongo_id}:`, err);
            return {
                success: false,
                message: err.message || "Communication processing failed",
                trackingId: null,
                trackedUrl: null,
            };
        }
    }

    private async fetchRenewalLeadBitlyUrl(leadData: any): Promise<string> {
        try {
            const reqBody = {
                leadIds: [leadData.lmw_mongo_id],
                projection: {
                    offlineInsurerLink: 1,
                },
            };

            // Call the health LMW API service
            const renewalLeadsData = await this.healthLmwApiService.getRenewalLeads(
                Constants.MODULE_NAMES.COMMUNICATION,
                reqBody,
                leadData.itms_ticket_id.toString(),
            );
            let originalBitlyUrl = "";

            if (renewalLeadsData && renewalLeadsData.length > 0) {
                const renewalLeadData = renewalLeadsData[0];
                originalBitlyUrl =
                    renewalLeadData.offlineInsurerLink ||
                    renewalLeadData.groups?.["1"]?.payment?.payment_offline_link ||
                    "";
            }

            return originalBitlyUrl;
        } catch (err) {
            this.logger.error("CustomerHealthCommunicationService ~ fetchRenewalLeadBitlyUrl ~ err:", err);
            return "";
        }
    }

    private async sendRenewalNoticeToCustomer(productType: string, lead: any, customerEmail: string) {
        try {
            const configName = Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_HEALTH_LMS_CUSTOMER_RN_DOWNLOAD;
            const templateData: ICommunicationConfig = await this.fetchTemplates(productType, configName);

            // Extract filename from renewal_doc_url and construct RN link for PDF attachment
            const fileName = lead.renewal_doc_url ? lead.renewal_doc_url.split("/").pop() : "";
            const attachmentLink = fileName ? `${Constants.RN_DOWNLOAD_LINK}${fileName}` : "";

            // Prepare email data
            const emailData = {
                customer_name: lead.proposer_details.full_name,
                prev_insurer_name: lead.order.order_details[1].insurer_name,
                prev_policy_number: lead.previous_policy_details.policy_number,
            };
            const emailDataObj = this.prepareEmailDataObject(emailData, templateData);
            await this.pushEmailCommunication(
                productType,
                templateData,
                emailDataObj,
                lead.itms_ticket_id,
                customerEmail,
                attachmentLink,
            );
        } catch (err) {
            this.logger.error("Error sending renewal notice to customer:", err);
            throw err;
        }
    }

    private async sendBitlyLinkToCustomer(requestData: CustomerRnBitlyReqDto, lead: any, originalBitlyUrl: string) {
        try {
            const normalizedBitlyUrl = this.normalizeUrl(originalBitlyUrl);
            const configName = Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_HEALTH_LMS_CUSTOMER_BITLY_LINK;
            const templateData: ICommunicationConfig = await this.fetchTemplates(requestData.productType, configName);

            const utmCampaign =
                requestData.business_type === Constants.businessSource.B2B
                    ? Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_health_lms_customer_bitly_link
                    : Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_lms_customer_bitly_link;

            const emailData = {
                customer_name: lead.proposer_details.full_name,
                prev_insurer_name: lead.order.order_details[1].insurer_name,
                pyp_end_date: lead.previous_policy_details.policy_end_date,
                prev_policy_number: lead.previous_policy_details.policy_number,
            };

            // Generate UTM tracking for bitly link
            const utmData = await this.generateUtmTrackingForCustomerCommunication(
                normalizedBitlyUrl,
                lead,
                requestData.productType,
                utmCampaign,
                Constants.UTM_PARAM_CONFIG.utm_source.lms,
            );

            // Prepare email data with tracked link
            const emailDataObj = this.prepareEmailDataObject(emailData, templateData, utmData.shortnedUrl);
            await this.pushEmailCommunication(
                requestData.productType,
                templateData,
                emailDataObj,
                lead.itms_ticket_id,
                requestData.customer_email,
            );

            return {
                trackingId: utmData.trackingId,
                trackedUrl: normalizedBitlyUrl,
            };
        } catch (err) {
            this.logger.error("Error sending Bitly link to customer:", err);
            throw err;
        }
    }

    private async generateUtmTrackingForCustomerCommunication(
        originalUrl: string,
        lead: any,
        productType: string,
        utmCampaign: string,
        utmSource: string,
    ) {
        try {
            // Prepare UTM custom parameters with all lead details
            const utmCustomParams = {
                request_id: lead.itms_ticket_id || "",
                policy_number: lead.previous_policy_details.policy_number || "",
                insurer_name: lead.order.order_details[1].insurer_name || "",
                plan_name: lead.order.order_details[1].plan || "",
                product_type: productType,
                communication_type: utmCampaign,
                original_url: originalUrl,
            };

            // Generate UTM tracked link
            const utmData = await this.utmTrackerService.generateUtmLink(
                originalUrl,
                lead.lmw_mongo_id || lead.itms_ticket_id?.toString(),
                lead.itms_ticket_id || 0,
                utmCampaign,
                utmSource,
                Constants.UTM_PARAM_CONFIG.utm_medium.email,
                utmCustomParams,
            );
            return utmData;
        } catch (err) {
            this.logger.error(`Error generating UTM tracking for ${utmCampaign}:`, err);
            return {
                shortnedUrl: originalUrl,
                trackingId: null,
            };
        }
    }

    private prepareEmailDataObject(emailData: any, templateData: ICommunicationConfig, trackedUrl?: string) {
        const dataObj = {};
        const templateConfigMap = templateData?.config_value?.template_variable_mapping;

        for (const key in templateConfigMap) {
            if (key === "Payment_Link") {
                dataObj[key] = trackedUrl || "";
            } else if (Object.prototype.hasOwnProperty.call(templateConfigMap, key)) {
                const templateVal = templateConfigMap[key];
                dataObj[key] = emailData[templateVal] ?? "";
            }
        }

        return dataObj;
    }

    private async fetchTemplates(productType: string, configName: string) {
        try {
            const conditionObj = {
                config_name: configName,
                product_type: productType,
                status: 1,
            };
            const template = await this.communicationConfigRepository.findOne(conditionObj);
            if (!ValidationUtility.isEmpty(template)) {
                return Promise.resolve(template);
            }
            throw ResponseFormatter.getFormattedError("CHCS004", MessageConstants.NO_DATA_FOUND);
        } catch (err) {
            this.logger.error("CustomerHealthCommunicationService ~ fetchTemplates ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CHCS003", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    private async pushEmailCommunication(
        productType: string,
        templateConfig: ICommunicationConfig,
        emailDataObj: any,
        uniqId: number,
        sentTo: string,
        attachmentLink?: string,
    ) {
        try {
            const emailCommData: IEmailCommunicationInterface = {
                template_name: templateConfig?.config_value.template_name,
                template_variable: JSON.stringify(emailDataObj),
                to: JSON.stringify({
                    [sentTo]: "",
                }),
                reference_type: productType,
                reference_id: uniqId.toString(),
            };

            if (attachmentLink) {
                emailCommData.attachment_path = JSON.stringify({ "RenewalNotice.pdf": attachmentLink });
                emailCommData.custom_attachment_name = true;
            }

            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                { data: emailCommData },
                String(uniqId),
            );
            if (response && response.statusCode === 200 && response.status === "T") {
                return Promise.resolve({ status: 200, message: "Customer Email sent successfully." });
            }
            throw ResponseFormatter.getFormattedError(
                "CHCS005",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("CustomerHealthCommunicationService ~ pushEmailCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CHCS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private normalizeUrl(url: string): string {
        if (!url) {
            return url;
        }

        const trimmedUrl = url.trim();
        if (/^https?:\/\//i.test(trimmedUrl)) {
            return trimmedUrl;
        }

        return `https://${trimmedUrl}`;
    }
}
