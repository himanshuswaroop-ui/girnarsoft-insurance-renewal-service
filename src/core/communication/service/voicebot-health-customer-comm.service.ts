import { Injectable, Inject } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { ArrayUtility } from "src/lib/arrayUtility.lib";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "src/core/common/services/whatsAppCommunication.service";
import { VoicebotHealthBitlyCommunicationDto } from "../dto/voicebot-health-communication.dto";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";

@Injectable()
export class VoicebotHealthCustomerService {
    constructor(
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly encryptionService: EncryptionService,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly whatsAppCommunicationService: WhatsAppCommunicationService,
        private readonly utmTrackerService: UTMTrackerService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async processCustomerRnCommunication(itmsTicketId: number, businessType: string) {
        try {
            this.logger.debug(
                "VoicebotHealthCustomerService ~ processCustomerRnCommunication ~ itmsTicketId:",
                itmsTicketId,
                businessType,
            );

            // Fetch health lead data with required projections
            const healthLeadData = await this.fetchHealthLeadData(itmsTicketId);

            if (!healthLeadData) {
                return Promise.reject(ResponseFormatter.getFormattedError("VHCS001", MessageConstants.NO_DATA_FOUND));
            }
            const encryptEmailObj = { email: healthLeadData.proposer_details.email };
            const decryptEmailObj = await this.encryptionService.getDecrypt(encryptEmailObj, String(itmsTicketId));

            // Fetch communication config data
            const configName =
                businessType === Constants.businessSource.B2B
                    ? Constants.COMMUNICATION_CONFIG_NAME.VOICEBOT_HEALTH_B2B_CUSTOMER_RN
                    : ""; // TODO: Add the config name for B2C when used in future
            const communicationConfigData = await this.fetchCommunicationConfigData(
                configName,
                businessType,
                Constants.COMMUNICATION_MEDIUM.EMAIL,
            );

            if (!communicationConfigData) {
                return Promise.reject(ResponseFormatter.getFormattedError("VHCS002", MessageConstants.NO_DATA_FOUND));
            }

            // Prepare data structure for future implementation
            const emailCommData = this.prepareRnMailContent(
                healthLeadData,
                communicationConfigData,
                decryptEmailObj.email,
            );
            this.logger.debug(
                "VoicebotHealthCustomerService ~ processCustomerRnCommunication ~ preparedData:",
                emailCommData,
            );

            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                { data: emailCommData },
                String(itmsTicketId),
            );
            if (response && response.statusCode === 200 && response.status === "T") {
                return Promise.resolve({
                    status: 200,
                    message: "Customer RN communication sent successfully",
                    data: {
                        itms_ticket_id: itmsTicketId,
                    },
                });
            }
            throw ResponseFormatter.getFormattedError(
                "VHCS003",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("VoicebotHealthCustomerService ~ processCustomerRnCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VHCS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async fetchHealthLeadData(itmsTicketId: number) {
        try {
            const condition = { itms_ticket_id: itmsTicketId };
            const projection = {
                itms_ticket_id: 1,
                "proposer_details.full_name": 1,
                "proposer_details.email": 1,
                "proposer_details.mobile": 1,
                "order.order_details.1.insurer_name": 1,
                "order.order_details.1.policy_number": 1,
                "order.order_details.1.plan": 1,
                "order.order_details.1.plan_id": 1,
                "order.order_details.1.insurer_slug": 1,
                "previous_policy_details.policy_number": 1,
                "previous_policy_details.policy_end_date": 1,
                renewal_doc_url: 1,
                lmw_mongo_id: 1,
                bitly_url: 1,
                insurerOfflineLink: 1,
                masterData: 1,
            };

            const response = await this.healthLeadRepository.find(condition, projection, null, null, 1);
            return response[0];
        } catch (err) {
            this.logger.error("VoicebotHealthCustomerService ~ fetchHealthLeadData ~ err:", err);
            throw err;
        }
    }

    private async fetchCommunicationConfigData(configName: string, businessType: string, communicationMedium: number) {
        try {
            const condition = {
                config_name: configName,
                product_type: Constants.PRODUCT_TYPE_MAPPING.health,
                business_source: businessType,
                status: 1,
                communication_medium: communicationMedium,
            };

            const response = await this.communicationConfigRepository.findOne(condition);
            return response;
        } catch (err) {
            this.logger.error("VoicebotHealthCustomerService ~ fetchCommunicationConfigData ~ err:", err);
            throw err;
        }
    }

    private prepareRnMailContent(healthLeadData: any, communicationConfigData: any, customerEmail: string) {
        try {
            const templateVariableMapping = communicationConfigData.config_value.template_variable_mapping;
            const templateData = {};
            for (const key in templateVariableMapping) {
                const templateVal = templateVariableMapping[key];
                templateData[key] = ArrayUtility.getNestedValueFromObject(healthLeadData, templateVal) ?? "";
            }
            const fileName = healthLeadData.renewal_doc_url.split("/").pop();
            const attchmentLink = `${Constants.RN_DOWNLOAD_LINK}${fileName}`;
            const mailData: IEmailCommunicationInterface = {
                template_name: communicationConfigData?.config_value.template_name,
                template_variable: JSON.stringify(templateData),
                to: JSON.stringify({
                    [customerEmail]: healthLeadData.proposer_details.full_name,
                }),
                reference_type: Constants.PRODUCT_TYPE_MAPPING.health,
                reference_id: healthLeadData.itms_ticket_id,
                attachment_path: JSON.stringify({ "RenewalNotice.pdf": attchmentLink }),
                custom_attachment_name: true,
            };

            return mailData;
        } catch (err) {
            this.logger.error("VoicebotHealthCustomerService ~ prepareRnMailContent ~ err:", err);
            throw err;
        }
    }

    public async processCustomerPaymentLinkCommunication(body: VoicebotHealthBitlyCommunicationDto) {
        try {
            this.logger.debug("VoicebotHealthCustomerService ~ processCustomerBitlyCommunication ~ request:", body);
            const { itms_ticket_id, business_type, communication_mediums } = body;

            // Fetch health lead data
            const healthLeadData = await this.fetchHealthLeadData(itms_ticket_id);
            if (!healthLeadData) {
                return Promise.reject(ResponseFormatter.getFormattedError("VHCS005", MessageConstants.NO_DATA_FOUND));
            }

            // Decrypt customer data
            const encryptedData = {
                email: healthLeadData.proposer_details.email,
                mobile: healthLeadData.proposer_details.mobile,
            };
            const decryptedData = await this.encryptionService.getDecrypt(encryptedData, String(itms_ticket_id));
            this.logger.debug("VoicebotHealthCustomerService ~ decryptedData:", decryptedData);

            const configName =
                business_type === Constants.businessSource.B2B
                    ? Constants.COMMUNICATION_CONFIG_NAME.VOICEBOT_HEALTH_B2B_CUSTOMER_PAYMENT_LINK
                    : ""; // TODO: Add the config name for B2C when used in future

            let link = healthLeadData.bitly_url || healthLeadData.insurerOfflineLink;
            if (!link) {
                // check for offline insurer portal link
                const offlineInsurerPortalLink =
                    healthLeadData?.masterData?.[healthLeadData?.order?.order_details?.[1]?.insurer_slug]?.[
                        healthLeadData?.order?.order_details?.[1]?.plan_id
                    ]?.insurers?.[0]?.planData?.[0]?.renewalRedirectionUrl || "";
                if (offlineInsurerPortalLink) {
                    link = offlineInsurerPortalLink;
                } else {
                    return Promise.reject(ResponseFormatter.getFormattedError("VHCS006", "Payment link not found"));
                }
            }

            // Prepare UTM tracking data (common for all mediums)
            const utm_custom_params = {
                insurer_name: healthLeadData.order?.order_details?.[1]?.insurer_name || "",
                policy_number: healthLeadData.previous_policy_details?.policy_number || "",
                plan_name: healthLeadData.order?.order_details?.[1]?.plan || "",
            };

            // Process all communication mediums in parallel
            const communicationPromises = communication_mediums.map(async (communication_medium) => {
                try {
                    const communicationMediumVal = Constants.COMMUNICATION_MEDIUM[communication_medium.toUpperCase()];

                    // Fetch communication config for this medium
                    const communicationConfigData = await this.fetchCommunicationConfigData(
                        configName,
                        business_type,
                        communicationMediumVal,
                    );

                    if (!communicationConfigData) {
                        return {
                            medium: communication_medium,
                            status: "failed",
                            error: "Communication config not found",
                            error_code: "VHCS009",
                        };
                    }

                    // Generate UTM tracking for this medium
                    const utm_campaign = Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_health_bitly_payment;
                    const utm_source = Constants.UTM_PARAM_CONFIG.utm_source[communication_medium.toLowerCase()];
                    const utm_medium = Constants.UTM_PARAM_CONFIG.utm_medium.voicebot;

                    const utmTrackingData = await this.utmTrackerService.generateUtmLink(
                        link,
                        healthLeadData.lmw_mongo_id,
                        itms_ticket_id,
                        utm_campaign,
                        utm_source,
                        utm_medium,
                        utm_custom_params,
                    );

                    // Prepare communication data
                    const communicationData = this.preparePaymentLinkContent(
                        healthLeadData,
                        communicationConfigData,
                        decryptedData,
                        communicationMediumVal,
                        utmTrackingData,
                    );

                    // Send communication
                    const response = await this.sendPaymentLinkCommunication(
                        communicationData,
                        itms_ticket_id,
                        communicationMediumVal,
                    );

                    // Check if communication was successful
                    const isSuccess =
                        communicationMediumVal === Constants.COMMUNICATION_MEDIUM.WHATSAPP
                            ? response?.whatsapp_status?.SUCCESS_IDS?.length > 0
                            : response && response.statusCode === 200 && response.status === "T";

                    return {
                        medium: communication_medium,
                        status: isSuccess ? "sent" : "failed",
                        error: isSuccess ? null : "Communication service error",
                        error_code: isSuccess ? null : "VHCS010",
                    };
                } catch (error) {
                    this.logger.error(`Error processing ${communication_medium} communication:`, error);
                    return {
                        medium: communication_medium,
                        status: "failed",
                        error: error.message || "Unknown error occurred",
                        error_code: error.code || "VHCS011",
                    };
                }
            });

            // Wait for all communications to complete
            const results = await Promise.allSettled(communicationPromises);

            // Process results
            const communicationResults = results.map((result, index) => {
                if (result.status === "fulfilled") {
                    return result.value;
                } else {
                    return {
                        medium: communication_mediums[index],
                        status: "failed",
                        error: result.reason?.message || "Promise rejected",
                        error_code: "VHCS012",
                    };
                }
            });

            this.logger.debug("VoicebotHealthCustomerService ~ communicationResults:", communicationResults);

            // Create simplified response with boolean flags for each medium
            const responseData = {
                itms_ticket_id,
                business_type,
                email: false,
                whatsapp: false,
            };

            // Set boolean flags based on communication results
            communicationResults.forEach((result) => {
                if (result.medium.toLowerCase() === "email" && result.status === "sent") {
                    responseData.email = true;
                } else if (result.medium.toLowerCase() === "whatsapp" && result.status === "sent") {
                    responseData.whatsapp = true;
                }
            });

            return Promise.resolve({
                status: 200,
                message: `Customer payment link communication processed.`,
                data: responseData,
            });
        } catch (err) {
            this.logger.error("VoicebotHealthCustomerService ~ processCustomerBitlyCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VHCS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private preparePaymentLinkContent(
        healthLeadData: any,
        communicationConfigData: any,
        decryptedData: any,
        communicationMediumVal: number,
        utmTrackingData: { shortnedUrl: string },
    ) {
        try {
            const templateVariableMapping = communicationConfigData.config_value.template_variable_mapping;
            if (communicationMediumVal === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                const templateData = {};
                for (const key in templateVariableMapping) {
                    if (key === "Payment_Link") {
                        templateData[key] = utmTrackingData.shortnedUrl;
                        continue;
                    }
                    const templateVal = templateVariableMapping[key];
                    templateData[key] = ArrayUtility.getNestedValueFromObject(healthLeadData, templateVal) ?? "";
                }
                const mailData: IEmailCommunicationInterface = {
                    template_name: communicationConfigData?.config_value.template_name,
                    template_variable: JSON.stringify(templateData),
                    to: JSON.stringify({
                        [decryptedData.email]: healthLeadData.proposer_details.full_name,
                    }),
                    reference_type: Constants.PRODUCT_TYPE_MAPPING.health,
                    reference_id: healthLeadData.itms_ticket_id,
                };

                return mailData;
            } else if (communicationMediumVal === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                const templateData = {};
                for (const key in templateVariableMapping) {
                    if (key === "RENEWAL_LINK") {
                        templateData[key] = utmTrackingData.shortnedUrl.split("/").pop();
                        continue;
                    }
                    const templateVal = templateVariableMapping[key];
                    templateData[key] = ArrayUtility.getNestedValueFromObject(healthLeadData, templateVal) ?? "";
                }
                const preparedData = {
                    data: {
                        to: decryptedData.mobile,
                        template_name: communicationConfigData?.config_value.template_name,
                        data_attributes: templateData,
                    },
                };
                return preparedData;
            } else {
                throw ResponseFormatter.getFormattedError("VHCS008", MessageConstants.NO_DATA_FOUND);
            }
        } catch (err) {
            this.logger.error("VoicebotHealthCustomerService ~ preaprePaymentLinkContent ~ err:", err);
            throw err;
        }
    }

    private async sendPaymentLinkCommunication(
        communicationData: any,
        itms_ticket_id: number,
        communicationMediumVal: number,
    ) {
        try {
            if (communicationMediumVal === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                const emailResponse = await this.communicationAPIService.sendEmailCommunication(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    { data: communicationData },
                    String(itms_ticket_id),
                );
                return emailResponse;
            }
            if (communicationMediumVal === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                const whatsappResponse = await this.whatsAppCommunicationService.sendWhatsAppCommunication(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    communicationData,
                    String(itms_ticket_id),
                );
                return whatsappResponse;
            }
            throw new Error(`Unsupported communication medium: ${communicationMediumVal}`);
        } catch (err) {
            this.logger.error("VoicebotHealthCustomerService ~ sendPaymentLinkCommunication ~ err:", err);
            throw err;
        }
    }
}
