import { Injectable, Inject } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";
import { Constants } from "src/config/constants/constants";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { CustomerRnBitlyReqDto, CommunicationType } from "../dto/customer-communication.dto";
import moment from "moment";

@Injectable()
export class CustomerCommunicationService {
    // This service is used for sending direct communication to customer for renewal notice and bitly link for ulms
    constructor(
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly utmTrackerService: UTMTrackerService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async sendCustomerRnOrBitly(productType: string, requestData: CustomerRnBitlyReqDto) {
        try {
            this.logger.debug("CustomerDirectCommunicationService ~ sendCustomerRnOrBitly ~ requestData:", requestData);

            // Fetch lead data based on product type using itms_ticket_id
            const leadData = await this.fetchLeadDataByItmsTicketId(requestData.prev_request_id);

            if (!leadData) {
                return Promise.reject(ResponseFormatter.getFormattedError("CDCS002", MessageConstants.NO_DATA_FOUND));
            }

            // Process single lead and send appropriate communication
            const result = await this.processCustomerCommunication(productType, leadData, requestData);

            return Promise.resolve({
                status: 200,
                message: `Customer ${requestData.sentType} communication processed successfully`,
                data: {
                    communication_type: requestData.sentType,
                    customer_email: requestData.customer_email,
                    prev_request_id: requestData.prev_request_id,
                    success: result.success,
                    message: result.message,
                    tracking_id: result.trackingId || null,
                    // tracked_url: result.trackedUrl || null,
                },
            });
        } catch (err) {
            this.logger.error("CustomerDirectCommunicationService ~ sendCustomerRnOrBitly ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDCS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async fetchLeadDataByItmsTicketId(itmsTicketId: string) {
        try {
            const condition = { itms_ticket_id: itmsTicketId };
            const projection = {
                customer_name: 1,
                mobile_number_decrypted: 1,
                customer_email_decrypted: 1,
                vehicle_category: 1,
                prev_policy_type: 1,
                registration_number: 1,
                make_model_name: 1,
                pyp_start_date: 1,
                pyp_end_date: 1,
                lmw_mongo_id: 1,
                renewal_doc_url: 1,
                bitly_url: 1,
                insurerOfflineLink: 1,
                itms_ticket_id: 1,
                central_make_name: 1,
                central_model_name: 1,
                central_version_name: 1,
                previous_insurer_name: 1,
            };

            const response = await this.motorLeadRepository.find(condition, projection, null, null, 1);
            return response[0];
        } catch (err) {
            this.logger.error("CustomerDirectCommunicationService ~ fetchLeadDataByItmsTicketId ~ err:", err);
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

                const result = await this.sendRenewalNoticeToCustomer(productType, leadData, customerEmail);

                return {
                    success: true,
                    message: "Renewal notice sent successfully",
                    trackingId: result.trackingId,
                    trackedUrl: result.trackedUrl,
                };
            } else if (requestData.sentType === CommunicationType.BITLY_LINK) {
                if (!leadData.bitly_url && !leadData.insurerOfflineLink) {
                    throw new Error("Bitly URL not found for this lead");
                }

                const result = await this.sendBitlyLinkToCustomer(productType, leadData, customerEmail);

                return {
                    success: true,
                    message: "Bitly link sent successfully",
                    trackingId: result.trackingId,
                    trackedUrl: result.trackedUrl,
                };
            } else if (requestData.sentType === CommunicationType.ONLINE_LINK) {
                const shortLinkWithUtmParams = await this.generateB2bOnlineLink(leadData);
                await this.sendOnlineLinkToB2bCustomer(productType, leadData, customerEmail, shortLinkWithUtmParams);

                return {
                    success: true,
                    message: "Online link sent successfully",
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

    private async sendRenewalNoticeToCustomer(productType: string, lead: any, customerEmail: string) {
        try {
            const configName = Constants.COMMUNICATION_CONFIG_NAME.CUSTOMER_RN_DOWNLOAD;
            const templateData: ICommunicationConfig = await this.fetchTemplates(productType, configName);

            // Extract filename from renewal_doc_url and construct RN link
            const fileName = lead.renewal_doc_url ? lead.renewal_doc_url.split("/").pop() : "";
            const originalRnLink = fileName ? `${Constants.RN_DOWNLOAD_LINK}${fileName}` : "";

            // Generate UTM tracking for renewal notice link
            const utmData = await this.generateUtmTrackingForCustomerCommunication(
                originalRnLink,
                customerEmail,
                lead,
                productType,
                Constants.UTM_PARAM_CONFIG.utm_campaign.customer_rn_download,
                Constants.UTM_PARAM_CONFIG.utm_source.email,
            );

            // Prepare email data with tracked link
            const emailDataObj = this.prepareEmailDataObject(lead, templateData, utmData.shortnedUrl);
            const subjectVarObj = {
                REGISTRATION_NUMBER: lead.registration_number || "",
            };

            await this.pushEmailCommunication(
                productType,
                templateData,
                emailDataObj,
                lead.itms_ticket_id,
                customerEmail,
                subjectVarObj,
            );

            this.logger.debug(
                `Renewal notice sent to customer: ${customerEmail} with tracking ID: ${utmData.trackingId}`,
            );

            return {
                trackingId: utmData.trackingId,
                trackedUrl: utmData.shortnedUrl,
            };
        } catch (err) {
            this.logger.error("Error sending renewal notice to customer:", err);
            throw err;
        }
    }

    private async sendBitlyLinkToCustomer(productType: string, lead: any, customerEmail: string) {
        try {
            const configName = Constants.COMMUNICATION_CONFIG_NAME.CUSTOMER_BITLY_LINK;
            const templateData: ICommunicationConfig = await this.fetchTemplates(productType, configName);

            // Get the original bitly URL
            const originalBitlyUrl = lead.bitly_url || lead.insurerOfflineLink;

            // Generate UTM tracking for bitly link
            const utmData = await this.generateUtmTrackingForCustomerCommunication(
                originalBitlyUrl,
                customerEmail,
                lead,
                productType,
                Constants.UTM_PARAM_CONFIG.utm_campaign.customer_bitly_link,
                Constants.UTM_PARAM_CONFIG.utm_source.email,
            );

            // Prepare email data with tracked link
            const emailDataObj = this.prepareEmailDataObject(lead, templateData, utmData.shortnedUrl);
            const subjectVarObj = {
                REGISTRATION_NUMBER: lead.registration_number || "",
            };

            await this.pushEmailCommunication(
                productType,
                templateData,
                emailDataObj,
                lead.itms_ticket_id,
                customerEmail,
                subjectVarObj,
            );

            this.logger.debug(`Bitly link sent to customer: ${customerEmail} with tracking ID: ${utmData.trackingId}`);

            return {
                trackingId: utmData.trackingId,
                trackedUrl: utmData.shortnedUrl,
            };
        } catch (err) {
            this.logger.error("Error sending Bitly link to customer:", err);
            throw err;
        }
    }

    private async generateUtmTrackingForCustomerCommunication(
        originalUrl: string,
        customerEmail: string,
        lead: any,
        productType: string,
        utmCampaign: string,
        utmSource: string,
    ) {
        try {
            // Prepare UTM custom parameters with all lead details for comprehensive tracking
            const utmCustomParams = {
                customer_name: lead.customer_name || "",
                customer_email: customerEmail || "",
                vehicle_category: lead.vehicle_category || "",
                registration_number: lead.registration_number || "",
                central_make_name: lead.central_make_name || "",
                central_model_name: lead.central_model_name || "",
                central_version_name: lead.central_version_name || "",
                previous_insurer_name: lead.previous_insurer_name || "",
                pyp_end_date: lead.pyp_end_date || "",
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
            this.logger.debug(`UTM tracking generated for ${utmCampaign}:`, {
                trackingId: utmData.trackingId,
                originalUrl,
                shortnedUrl: utmData.shortnedUrl,
            });

            return utmData;
        } catch (err) {
            this.logger.error(`Error generating UTM tracking for ${utmCampaign}:`, err);
            // Return original URL if UTM tracking fails
            return {
                shortnedUrl: originalUrl,
                trackingId: null,
            };
        }
    }

    private prepareEmailDataObject(
        lead: any,
        templateData: ICommunicationConfig,
        trackedUrl?: string,
        remainingDays?: number,
    ) {
        const dataObj = {};
        const templateConfigMap = templateData?.config_value?.template_variable_mapping;

        for (const key in templateConfigMap) {
            if (["RN_DOC_URL", "BITLY_URL", "RENEWAL_LINK"].includes(key)) {
                dataObj[key] = trackedUrl || "";
            } else if (key === "POLICY_EXPIRY_DAYS") {
                dataObj[key] = remainingDays;
            } else if (Object.prototype.hasOwnProperty.call(templateConfigMap, key)) {
                const templateVal = templateConfigMap[key];
                dataObj[key] = lead[templateVal] ?? "";
            }
        }

        return dataObj;
    }

    private async fetchTemplates(productType: string, configName: string) {
        try {
            const conditionObj = {
                config_name: configName,
                product_type: productType,
                business_source: Constants.businessSource.B2B,
                status: 1,
            };
            const template = await this.communicationConfigRepository.findOne(conditionObj);
            if (!ValidationUtility.isEmpty(template)) {
                return Promise.resolve(template);
            }
            throw ResponseFormatter.getFormattedError("CDCS006", MessageConstants.NO_DATA_FOUND);
        } catch (err) {
            this.logger.error("CustomerDirectCommunicationService ~ fetchTemplates ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CDCS007", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    private async pushEmailCommunication(
        productType: string,
        templateConfig: ICommunicationConfig,
        emailDataObj: any,
        uniqId: string,
        sentTo: string,
        subjectObj?: any,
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

            if (!ValidationUtility.isEmpty(subjectObj)) {
                emailCommData.subject_variable = JSON.stringify(subjectObj);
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
                "CDCS008",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("CustomerDirectCommunicationService ~ pushEmailCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDCS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async sendOnlineLinkToB2bCustomer(
        productType: string,
        lead: any,
        customerEmail: string,
        onlineLink: string,
    ) {
        try {
            // Calculate remaining days based on pyp_end_date
            let remainingDays = 0;
            if (lead.pyp_end_date) {
                const expiryDate = moment(lead.pyp_end_date, "YYYY-MM-DD").startOf("day");
                const currentDate = moment().startOf("day");
                if (expiryDate.isValid()) {
                    const daysLeft = expiryDate.diff(currentDate, "days");
                    remainingDays = daysLeft > 0 ? daysLeft : 0;
                }
            }

            const configName = Constants.COMMUNICATION_CONFIG_NAME.B2B_CUSTOMER_ONLINE_LINK;
            const templateData: ICommunicationConfig = await this.fetchTemplates(productType, configName);

            // Prepare email data with the online link (already shortened with UTM) and remaining days
            const emailDataObj = this.prepareEmailDataObject(lead, templateData, onlineLink, remainingDays);
            const subjectVarObj = {
                POLICY_EXPIRY_DAYS: remainingDays,
            };

            await this.pushEmailCommunication(
                productType,
                templateData,
                emailDataObj,
                lead.itms_ticket_id,
                customerEmail,
                subjectVarObj,
            );

            this.logger.debug(
                `Online link sent to customer: ${customerEmail} with link: ${onlineLink}, remaining days: ${remainingDays}`,
            );

            return {
                success: true,
                message: "Online link sent successfully",
            };
        } catch (err) {
            this.logger.error("Error sending online link to customer:", err);
            throw err;
        }
    }

    private async generateB2bOnlineLink(lead: any) {
        try {
            if (!lead.lmw_mongo_id || !lead.vehicle_category) {
                throw new Error("Lead missing lmw_mongo_id or vehicle_category required for online link");
            }

            const renewalLink = `${Constants.B2C_FRONTEND_BASE_URL}${lead.vehicle_category}-insurance/quotes?request=${lead.lmw_mongo_id}${Constants.B2C_SINGLE_CLICK_URL.DISABLE_SINGLE_CLICK}`;

            const utm_campaign = Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_motor_cx_payment_online;
            const utm_source = Constants.UTM_PARAM_CONFIG.utm_source.email;
            const utm_medium = Constants.UTM_PARAM_CONFIG.utm_medium.b2b_cc_nudge_lms;

            const shortendTrackingData = await this.utmTrackerService.generateUtmLink(
                renewalLink,
                lead.lmw_mongo_id,
                lead.itms_ticket_id,
                utm_campaign,
                utm_source,
                utm_medium,
            );

            const shortLinkWithUtmParams = shortendTrackingData.shortnedUrl;

            return shortLinkWithUtmParams;
        } catch (err) {
            this.logger.error("CustomerCommunicationService ~ generateB2bOnlineLink ~ err:", err);
            throw err;
        }
    }
}
