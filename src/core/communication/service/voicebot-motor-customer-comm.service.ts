import { Injectable, Inject } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { ArrayUtility } from "src/lib/arrayUtility.lib";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "src/core/common/services/whatsAppCommunication.service";
import { VoicebotMotorBitlyCommunicationDto } from "../dto/voicebot-motor-communication.dto";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";
import moment from "moment";
import { SingleClickService } from "src/core/singleClick/services/singleClick.service";

@Injectable()
export class VoicebotMotorCustomerService {
    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly whatsAppCommunicationService: WhatsAppCommunicationService,
        private readonly utmTrackerService: UTMTrackerService,
        private readonly singleClickService: SingleClickService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async processCustomerRnCommunication(itmsTicketId: number, businessType: string) {
        try {
            this.logger.debug(
                "VoicebotMotorCustomerService ~ processCustomerRnCommunication ~ itmsTicketId:",
                itmsTicketId,
                businessType,
            );

            // Fetch motor lead data with required projections
            const motorLeadData = await this.fetchMotorLeadData(itmsTicketId);

            if (!motorLeadData) {
                return Promise.reject(ResponseFormatter.getFormattedError("VMCS002", MessageConstants.NO_DATA_FOUND));
            }

            // Fetch communication config data
            const configName =
                businessType === Constants.businessSource.B2B
                    ? Constants.COMMUNICATION_CONFIG_NAME.VOICEBOT_MOTOR_B2B_CUSTOMER_RN
                    : Constants.COMMUNICATION_CONFIG_NAME.VOICEBOT_MOTOR_B2C_CUSTOMER_RN;
            const communicationConfigData = await this.fetchCommunicationConfigData(
                configName,
                businessType,
                Constants.COMMUNICATION_MEDIUM.EMAIL,
            );

            if (!communicationConfigData) {
                return Promise.reject(ResponseFormatter.getFormattedError("VMCS003", MessageConstants.NO_DATA_FOUND));
            }

            // Prepare data structure for future implementation
            const emailCommData = this.prepareRnMailContent(
                motorLeadData,
                communicationConfigData,
                motorLeadData.customer_email_decrypted,
            );
            this.logger.debug(
                "VoicebotMotorCustomerService ~ processCustomerRnCommunication ~ preparedData:",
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
                "VMCS004",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("VoicebotMotorCustomerService ~ processCustomerRnCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VMCS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async fetchMotorLeadData(itmsTicketId: number) {
        try {
            const projection = {
                itms_ticket_id: 1,
                customer_name: 1,
                customer_email_decrypted: 1,
                registration_number: 1,
                bitly_url: 1,
                insurerOfflineLink: 1,
                previous_policy_details: 1,
                mobile_number_decrypted: 1,
                lmw_mongo_id: 1,
                _id: 1,
                central_make_name: 1,
                central_model_name: 1,
                central_version_name: 1,
                pyp_end_date: 1,
                make_model_name: 1,
                previous_insurer_name: 1,
                vehicle_category: 1,
                renewal_doc_url: 1,
            };

            const motorLeadData = await this.motorLeadRepository.findWithOptions(
                { itms_ticket_id: itmsTicketId },
                projection,
                0,
                1,
            );

            return motorLeadData?.[0];
        } catch (err) {
            this.logger.error("VoicebotMotorCustomerService ~ fetchMotorLeadData ~ err:", err);
            throw err;
        }
    }

    private async fetchCommunicationConfigData(configName: string, businessType: string, communicationMedium: number) {
        try {
            const condition = {
                config_name: configName,
                product_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                business_source: businessType,
                status: 1,
                communication_medium: communicationMedium,
            };

            const response = await this.communicationConfigRepository.findOne(condition);
            return response;
        } catch (err) {
            this.logger.error("VoicebotMotorCustomerService ~ fetchCommunicationConfigData ~ err:", err);
            throw err;
        }
    }

    private prepareRnMailContent(motorLeadData: any, communicationConfigData: any, customerEmail: string) {
        try {
            const templateVariableMapping = communicationConfigData.config_value.template_variable_mapping;
            const templateData = {};
            for (const key in templateVariableMapping) {
                const templateVal = templateVariableMapping[key];
                templateData[key] = ArrayUtility.getNestedValueFromObject(motorLeadData, templateVal) ?? "";
            }
            const fileName = motorLeadData.renewal_doc_url.split("/").pop();
            const attchmentLink = `${Constants.RN_DOWNLOAD_LINK}${fileName}`;
            const mailData: IEmailCommunicationInterface = {
                template_name: communicationConfigData?.config_value.template_name,
                template_variable: JSON.stringify(templateData),
                to: JSON.stringify({
                    [customerEmail]: motorLeadData.customer_name,
                }),
                reference_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                reference_id: motorLeadData.itms_ticket_id,
                attachment_path: JSON.stringify({ "RenewalNotice.pdf": attchmentLink }),
                custom_attachment_name: true,
            };

            return mailData;
        } catch (err) {
            this.logger.error("VoicebotMotorCustomerService ~ prepareRnMailContent ~ err:", err);
            throw err;
        }
    }

    public async processMotorCustomerPaymentLinkCommunication(body: VoicebotMotorBitlyCommunicationDto) {
        try {
            this.logger.debug(
                "VoicebotMotorCustomerService ~ processMotorCustomerPaymentLinkCommunication ~ request:",
                body,
            );
            const { itms_ticket_id, business_type, communication_mediums, insurer_id, plan_id } = body;

            // Fetch motor lead data
            const motorLeadData = await this.fetchMotorLeadData(itms_ticket_id);
            if (!motorLeadData) {
                return Promise.reject(ResponseFormatter.getFormattedError("VMCS002", MessageConstants.NO_DATA_FOUND));
            }

            // Config name for B2B
            const configName =
                business_type === Constants.businessSource.B2B
                    ? Constants.COMMUNICATION_CONFIG_NAME.VOICEBOT_MOTOR_B2B_CUSTOMER_PAYMENT_LINK
                    : Constants.COMMUNICATION_CONFIG_NAME.VOICEBOT_MOTOR_B2C_CUSTOMER_PAYMENT_LINK;
            // Determine link
            if (!motorLeadData.vehicle_category || !motorLeadData.lmw_mongo_id) {
                return Promise.reject(ResponseFormatter.getFormattedError("VMCS005", "Payment link not found"));
            }
            const link = await this.resolveMotorCustomerPaymentLink(motorLeadData, insurer_id, plan_id);

            // Prepare UTM tracking params
            const utm_custom_params = {
                insurer_name: (motorLeadData as any).previous_insurer_name || "",
                policy_number: (motorLeadData as any).prev_policy_number || "",
                request_id: (motorLeadData as any).itms_ticket_id || "",
                reg_number: (motorLeadData as any).registration_number || "",
            };

            // Process communication for all mediums
            const communicationPromises = communication_mediums.map(async (communication_medium) => {
                try {
                    const communicationMediumVal = Constants.COMMUNICATION_MEDIUM[communication_medium.toUpperCase()];

                    // Fetch config for this medium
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
                            error_code: "VMCS003",
                        };
                    }

                    // Generate UTM tracking link
                    const utm_campaign =
                        business_type === Constants.businessSource.B2B
                            ? Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_motor_cx_payment
                            : Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_motor_payment;
                    const utm_source = Constants.UTM_PARAM_CONFIG.utm_source[communication_medium.toLowerCase()];
                    const utm_medium = Constants.UTM_PARAM_CONFIG.utm_medium.voicebot;

                    const utmTrackingData = await this.utmTrackerService.generateUtmLink(
                        link,
                        motorLeadData.lmw_mongo_id,
                        itms_ticket_id,
                        utm_campaign,
                        utm_source,
                        utm_medium,
                        utm_custom_params,
                    );

                    // Prepare communication content
                    const communicationData = this.prepareMotorPaymentLinkContent(
                        motorLeadData,
                        communicationConfigData,
                        communicationMediumVal,
                        utmTrackingData,
                    );

                    // Send communication
                    const response = await this.sendPaymentLinkCommunication(
                        communicationData,
                        itms_ticket_id,
                        communicationMediumVal,
                    );
                    const isSuccess =
                        communicationMediumVal === Constants.COMMUNICATION_MEDIUM.WHATSAPP
                            ? response?.whatsapp_status?.SUCCESS_IDS?.length > 0
                            : response && response.statusCode === 200 && response.status === "T";

                    return {
                        medium: communication_medium,
                        status: isSuccess ? "sent" : "failed",
                        error: isSuccess ? null : "Communication service error",
                        error_code: isSuccess ? null : "VMCS004",
                    };
                } catch (error) {
                    this.logger.error(`Error processing ${communication_medium} communication:`, error);
                    return {
                        medium: communication_medium,
                        status: "failed",
                        error: error.message || "Unknown error occurred",
                        error_code: error.code || "VMCS001",
                    };
                }
            });

            const results = await Promise.allSettled(communicationPromises);

            const communicationResults = results.map((result, index) =>
                result.status === "fulfilled"
                    ? result.value
                    : {
                          medium: communication_mediums[index],
                          status: "failed",
                          error: result.reason?.message || "Promise rejected",
                          error_code: "VMCS001",
                      },
            );

            this.logger.debug("VoicebotMotorCustomerService ~ communicationResults:", communicationResults);

            const responseData = {
                itms_ticket_id,
                business_type,
                email: false,
                whatsapp: false,
            };

            communicationResults.forEach((result) => {
                if (result.medium.toLowerCase() === "email" && result.status === "sent") {
                    responseData.email = true;
                } else if (result.medium.toLowerCase() === "whatsapp" && result.status === "sent") {
                    responseData.whatsapp = true;
                }
            });

            return Promise.resolve({
                status: 200,
                message: `Motor customer payment link communication processed.`,
                data: responseData,
            });
        } catch (err) {
            this.logger.error(
                "VoicebotMotorCustomerService ~ processMotorCustomerPaymentLinkCommunication ~ err:",
                err,
            );
            if (err.code && err.message) return Promise.reject(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("VMCS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async resolveMotorCustomerPaymentLink(motorLeadData: any, insurerId?: number, planId?: number) {
        const quotesPageLink = this.buildQuotesPageLink(motorLeadData);
        const hasCompleteQuoteSelection = insurerId != null && planId != null;

        if (!hasCompleteQuoteSelection) {
            return quotesPageLink;
        }

        try {
            const vehicleType = Constants.vehicleCategoryMapping[motorLeadData.vehicle_category.toLowerCase()];
            const selectedQuotesResponse = await this.singleClickService.pushSelectedQuotes(
                planId,
                motorLeadData.lmw_mongo_id,
                insurerId,
                vehicleType,
            );

            if (this.isSelectedQuoteResponseSuccessful(selectedQuotesResponse)) {
                return this.buildProposalPageLink(motorLeadData);
            }

            this.logger.warn(
                "VoicebotMotorCustomerService ~ resolveMotorCustomerPaymentLink ~ quote selection failed; using quotes page",
                { itmsTicketId: motorLeadData.itms_ticket_id, insurerId, planId },
            );
        } catch (err) {
            this.logger.error(
                "VoicebotMotorCustomerService ~ resolveMotorCustomerPaymentLink ~ quote selection error; using quotes page",
                err,
            );
        }

        return quotesPageLink;
    }

    private isSelectedQuoteResponseSuccessful(selectedQuotesResponse: any) {
        const message =
            selectedQuotesResponse?.body?.message ??
            selectedQuotesResponse?.data?.message ??
            selectedQuotesResponse?.message;
        const quoteErrors =
            selectedQuotesResponse?.body?.quoteErrors ??
            selectedQuotesResponse?.data?.quoteErrors ??
            selectedQuotesResponse?.quoteErrors ??
            [];
        const hasQuoteErrors = Array.isArray(quoteErrors) ? quoteErrors.length > 0 : Boolean(quoteErrors);

        return (
            typeof message === "string" &&
            message.toLowerCase() === MessageConstants.SELECTED_QUOTES_SUCCESS_RESPONSE &&
            !hasQuoteErrors
        );
    }

    private buildQuotesPageLink(motorLeadData: any) {
        return `${Constants.B2C_FRONTEND_BASE_URL}${motorLeadData.vehicle_category}-insurance/quotes?request=${motorLeadData.lmw_mongo_id}${Constants.B2C_SINGLE_CLICK_URL.DISABLE_SINGLE_CLICK}`;
    }

    private buildProposalPageLink(motorLeadData: any) {
        return `${Constants.B2C_FRONTEND_BASE_URL}${motorLeadData.vehicle_category}-insurance${Constants.B2C_SINGLE_CLICK_URL.PROPOSAL_PAGE}${motorLeadData.lmw_mongo_id}#step1`;
    }

    private prepareMotorPaymentLinkContent(
        motorLeadData: any,
        communicationConfigData: any,
        communicationMediumVal: number,
        utmTrackingData: { shortnedUrl: string },
    ) {
        try {
            const templateVariableMapping = communicationConfigData.config_value.template_variable_mapping;
            if (communicationMediumVal === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                const templateData = {};
                for (const key in templateVariableMapping) {
                    if (key === "RENEWAL_LINK") {
                        templateData[key] = utmTrackingData.shortnedUrl;
                        continue;
                    } else if (key === "POLICY_EXPIRY_DAYS") {
                        const expiryDate = moment(motorLeadData.pyp_end_date);
                        const currentDate = moment();
                        const daysLeft = expiryDate.diff(currentDate, "days");
                        templateData[key] = daysLeft > 0 ? daysLeft.toString() : "0";
                        continue;
                    }
                    const templateVal = templateVariableMapping[key];
                    templateData[key] = ArrayUtility.getNestedValueFromObject(motorLeadData, templateVal) ?? "";
                }

                const mailData: IEmailCommunicationInterface = {
                    template_name: communicationConfigData?.config_value.template_name,

                    template_variable: JSON.stringify(templateData),
                    to: JSON.stringify({
                        [motorLeadData.customer_email_decrypted]: motorLeadData.customer_name,
                    }),
                    reference_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                    reference_id: motorLeadData.itms_ticket_id,
                };

                return mailData;
            } else if (communicationMediumVal === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                const templateData = {};
                for (const key in templateVariableMapping) {
                    if (key === "RENEWAL_LINK") {
                        templateData[key] = utmTrackingData.shortnedUrl.split("/").pop();
                        continue;
                    }
                    if (key === "days_left") {
                        // Calculate days left until expiry
                        const expiryDate = moment(motorLeadData.pyp_end_date);
                        const currentDate = moment();
                        const daysLeft = expiryDate.diff(currentDate, "days");
                        templateData[key] = daysLeft > 0 ? daysLeft.toString() : "0";
                        continue;
                    }
                    const templateVal = templateVariableMapping[key];
                    templateData[key] = ArrayUtility.getNestedValueFromObject(motorLeadData, templateVal) ?? "";
                }

                return {
                    data: {
                        to: (motorLeadData as any).mobile_number_decrypted,
                        template_name: communicationConfigData?.config_value.template_name,
                        data_attributes: templateData,
                    },
                };
            } else {
                throw ResponseFormatter.getFormattedError("VMCS003", MessageConstants.NO_DATA_FOUND);
            }
        } catch (err) {
            this.logger.error("VoicebotMotorCustomerService ~ prepareMotorPaymentLinkContent ~ err:", err);
            throw err;
        }
    }

    private async sendPaymentLinkCommunication(
        communicationData: any,
        itmsTicketId: number,
        communicationMedium: number,
    ) {
        try {
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                return await this.communicationAPIService.sendEmailCommunication(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    { data: communicationData },
                    String(itmsTicketId),
                );
            } else if (communicationMedium === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                return await this.whatsAppCommunicationService.sendWhatsAppCommunication(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    communicationData,
                    String(itmsTicketId),
                );
            } else {
                throw new Error(`Unsupported communication medium: ${communicationMedium}`);
            }
        } catch (err) {
            this.logger.error("VoicebotMotorCustomerService ~ sendCommunication ~ err:", err);
            throw err;
        }
    }
}
