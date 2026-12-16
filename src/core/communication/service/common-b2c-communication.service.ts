import { Inject, Injectable } from "@nestjs/common";
import { IMotorLeadDoc } from "src/core/motorLead/interfaces/motorLead.interface";
import {
    ICommunicationHealthDetails,
    ICommunicationQueueObj,
    ICommunicationSmeDetails,
} from "../interfaces/communication.interface";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { CommunicationConfig } from "src/core/common/schema/communicationConfig.schema";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { LeadCommunicationDto } from "../dto/communication.dto";
import _ from "lodash";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";

@Injectable()
export class CommonB2CCommunicationService {
    // This service is used for B2C communication to customers, this is for b2c customer and used in health b2c and motor b2c communication service
    constructor(
        private readonly rabbitMqClient: RabbitMqClient,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly utmTrackerService: UTMTrackerService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async prepareAndPushB2CCommunication(
        templates: ICommunicationConfig[],
        totalLeads: IMotorLeadDoc[] | ICommunicationHealthDetails[] | ICommunicationSmeDetails[],
        bookedLeads: any[],
        query: LeadCommunicationDto,
        productType?: string,
    ) {
        try {
            const remainingDays: number = query.remaining_days;
            const communicationMedium: number = query.communication_medium;
            const leadsPushedToQueue: any[] = [];

            const smsTemplate: ICommunicationConfig = _.find(templates, {
                communication_medium: Constants.COMMUNICATION_MEDIUM.SMS,
            });
            const whatsappTemplate: ICommunicationConfig = _.find(templates, {
                communication_medium: Constants.COMMUNICATION_MEDIUM.WHATSAPP,
            });
            const emailTemplate: ICommunicationConfig = _.find(templates, {
                communication_medium: Constants.COMMUNICATION_MEDIUM.EMAIL,
            });

            for (const lead of totalLeads) {
                if (bookedLeads.includes(String(lead.lmw_mongo_id))) {
                    continue;
                }
                const responseObj = {
                    lead_id: lead._id,
                    communicationQueueResponse: {},
                };
                // sms
                if (!communicationMedium || communicationMedium === Constants.COMMUNICATION_MEDIUM.SMS) {
                    if (smsTemplate?.status) {
                        await this.prepareAndPushSmsObject(smsTemplate, lead, productType, remainingDays);
                        responseObj.communicationQueueResponse = {
                            ...responseObj.communicationQueueResponse,
                            sms: true,
                        };
                    } else {
                        responseObj.communicationQueueResponse = {
                            ...responseObj.communicationQueueResponse,
                            sms: false,
                        };
                    }
                }
                // whatsapp
                if (!communicationMedium || communicationMedium === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                    if (whatsappTemplate?.status) {
                        await this.prepareAndPushWhatsappObject(whatsappTemplate, lead, productType, remainingDays);
                        responseObj.communicationQueueResponse = {
                            ...responseObj.communicationQueueResponse,
                            whatsapp: true,
                        };
                    } else {
                        responseObj.communicationQueueResponse = {
                            ...responseObj.communicationQueueResponse,
                            whatsapp: false,
                        };
                    }
                }
                // email
                if (!communicationMedium || communicationMedium === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                    if (emailTemplate?.status) {
                        await this.prepareAndPushEmailObject(emailTemplate, lead, productType, remainingDays);
                        responseObj.communicationQueueResponse = {
                            ...responseObj.communicationQueueResponse,
                            email: true,
                        };
                    } else {
                        responseObj.communicationQueueResponse = {
                            ...responseObj.communicationQueueResponse,
                            email: false,
                        };
                    }
                }
                leadsPushedToQueue.push(responseObj);
            }
            return Promise.resolve(leadsPushedToQueue);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CCS001", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    async prepareAndPushSmsObject(
        template: CommunicationConfig,
        lead: any,
        productType: string,
        remainingDays: number,
    ) {
        try {
            const { dataObj, trackingId } = await this.prepareDataObject(lead, remainingDays, template, productType);
            const mobileNumber = lead?.mobile_number_decrypted || lead?.mobile_number;
            const smsObj: ICommunicationQueueObj = {
                product_type: productType,
                communication_medium: Constants.COMMUNICATION_MEDIUM.SMS, // Whatsapp/SMS/Email
                remaining_days: remainingDays,
                itms_ticket_id: lead.itms_ticket_id,
                data: {
                    template_name: template?.config_value.template_name,
                    sms_variable: JSON.stringify(dataObj),
                    sent_to: JSON.stringify([mobileNumber]),
                    sender: Constants.BUSINESS_TYPES.RENEWAL,
                    reference_type: productType,
                    reference_id: lead?._id,
                },
                business_source: Constants.businessSource.B2C,
                trackingId,
            };

            this.pushToQueue(smsObj);
            return Promise.resolve({ status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            Promise.reject(ResponseFormatter.getFormattedError("CCS002", MessageConstants.FAILED_AT_DATA_PREPRATION));
        }
    }

    async prepareAndPushWhatsappObject(
        template: CommunicationConfig,
        lead: any,
        productType: string,
        remainingDays: number,
    ) {
        try {
            const { dataObj, trackingId } = await this.prepareDataObject(lead, remainingDays, template, productType);
            const whatsappObj: ICommunicationQueueObj = {
                product_type: productType,
                communication_medium: Constants.COMMUNICATION_MEDIUM.WHATSAPP, // Whatsapp/SMS/Email
                remaining_days: remainingDays,
                itms_ticket_id: lead.itms_ticket_id,
                data: {
                    campaign_code: template.config_value.template_name,
                    template_name: template.config_value.template_name,
                    to: "91" + (lead.mobile_number_decrypted || lead.mobile_number),
                    data_attributes: dataObj,
                    reference_type: remainingDays,
                    reference_id: lead._id,
                },
                business_source: Constants.businessSource.B2C,
                trackingId,
            };

            this.pushToQueue(whatsappObj);
            return Promise.resolve({ status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            Promise.reject(ResponseFormatter.getFormattedError("CCS003", MessageConstants.FAILED_AT_DATA_PREPRATION));
        }
    }

    async prepareAndPushEmailObject(
        template: CommunicationConfig,
        lead: any,
        productType: string,
        remainingDays: number,
    ) {
        try {
            const { dataObj, trackingId } = await this.prepareDataObject(lead, remainingDays, template, productType);
            const subjectObj = this.prepareSubjectDataObject(lead, remainingDays, template, productType);
            const emailObj: ICommunicationQueueObj = {
                product_type: productType,
                communication_medium: Constants.COMMUNICATION_MEDIUM.EMAIL, // Whatsapp/SMS/Email
                remaining_days: remainingDays,
                itms_ticket_id: lead.itms_ticket_id,
                data: {
                    template_name: template?.config_value.template_name,
                    template_variable: JSON.stringify(dataObj),
                    // subject_variable: JSON.stringify(subjectObj),
                    to: JSON.stringify({
                        [lead?.customer_email_decrypted]: lead?.customer_name,
                    }),
                    reference_type: productType,
                    reference_id: lead._id,
                },
                business_source: Constants.businessSource.B2C,
                trackingId,
            };
            if (!ValidationUtility.isEmpty(subjectObj)) {
                emailObj.data.subject_variable = JSON.stringify(subjectObj);
            }

            this.pushToQueue(emailObj);
            return Promise.resolve({ status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            Promise.reject(ResponseFormatter.getFormattedError("CCS004", MessageConstants.FAILED_AT_DATA_PREPRATION));
        }
    }

    private prepareSubjectDataObject(
        lead: any,
        remainingDays: number,
        template: ICommunicationConfig,
        productType: string,
    ) {
        const mappingArray = template?.config_value?.subject_variable_mapping;
        const expiryKeys = ["POLICY_EXPIRY_DAYS", "NUMBER_OF_DAYS_BEFORE_EXPIRY", "days_left"];
        if (ValidationUtility.isEmpty(mappingArray)) {
            return "";
        }
        const subjectObj = {};
        for (const key in mappingArray) {
            if (Object.prototype.hasOwnProperty.call(mappingArray, key)) {
                const value = mappingArray[key];

                if (expiryKeys.includes(key)) {
                    subjectObj[key] = remainingDays;
                    continue;
                }

                subjectObj[key] = lead[value];
            }
        }
        return subjectObj;
    }
    async prepareDataObject(lead: any, remainingDays: number, template: ICommunicationConfig, productType: string) {
        try {
            const dataObj = {};
            let trackingId = "";
            const mappingArray = template?.config_value?.template_variable_mapping;
            const renewalLinkKeys = ["RENEWAL_LINK", "QUOTE_LINK", "Payment_Link", "link"];
            const expiryKeys = ["POLICY_EXPIRY_DAYS", "NUMBER_OF_DAYS_BEFORE_EXPIRY", "days_left"];
            for (const key in mappingArray) {
                if (Object.prototype.hasOwnProperty.call(mappingArray, key)) {
                    const value = mappingArray[key];
                    if (renewalLinkKeys.includes(key)) {
                        const renewalLinkData = await this.prepareRenewalLinkWithUtm(template, lead, productType);
                        trackingId = renewalLinkData.trackingId;
                        dataObj[key] = renewalLinkData.url;
                        continue;
                    }
                    if (expiryKeys.includes(key)) {
                        dataObj[key] = remainingDays;
                        continue;
                    }
                    dataObj[key] = lead[value];
                }
            }
            return Promise.resolve({ dataObj, trackingId });
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            Promise.reject(
                ResponseFormatter.getFormattedError("CCS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async pushToQueue(dataObj: any) {
        try {
            this.rabbitMqClient.producer(
                Constants.QUEUE_CONFIG.renewalCommunicationExchange,
                Constants.QUEUE_CONFIG.renewalCommunicationRoutingKey,
                dataObj,
            );
            // this.rabbitMqClient.producer(null, null, dataObj, Constants.QUEUE_CONFIG.renewalCommunicationQueue);
            return Promise.resolve({ status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            Promise.reject(ResponseFormatter.getFormattedError("CCS006", MessageConstants.INTERNAL_ERROR));
        }
    }

    private getUtmCampaign(productType: string, businessSource: string): string {
        if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
            return businessSource === Constants.businessSource.B2C
                ? Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_motor_renewal_reminders
                : Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_motor_cx_payment_online;
        }
        return Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_renewal_reminders;
    }

    async prepareRenewalLinkWithUtm(
        template: ICommunicationConfig,
        lead: any,
        productType: string,
        businessSource: string = Constants.businessSource.B2C,
    ) {
        try {
            // const templateName = template.config_name;
            let renewalLink = "";
            const leadId = lead.lmw_mongo_id;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                renewalLink = `${Constants.B2C_FRONTEND_BASE_URL}${lead.vehicle_category}-insurance/quotes?request=${leadId}${Constants.B2C_SINGLE_CLICK_URL.DISABLE_SINGLE_CLICK}`;
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                renewalLink = `${Constants.B2C_FRONTEND_BASE_URL}health-insurance/health-confirm-renewal?_bitly_redirection=true&leadId=${leadId}`;
            }

            const utm_campaign = this.getUtmCampaign(productType, businessSource);
            const utm_custom_params = {
                utm_term: template.frequency,
            };
            let utm_source = "";
            let utm_medium = "";
            if (template.communication_medium === Constants.COMMUNICATION_MEDIUM.SMS) {
                utm_source = Constants.UTM_PARAM_CONFIG.utm_source.sms;
                utm_medium = Constants.UTM_PARAM_CONFIG.utm_medium.message;
            } else if (template.communication_medium === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                utm_source = Constants.UTM_PARAM_CONFIG.utm_source.whatsapp;
                // For B2B, use b2b_cc_nudge as utm_medium, otherwise use message
                utm_medium =
                    businessSource === Constants.businessSource.B2B
                        ? Constants.UTM_PARAM_CONFIG.utm_medium.b2b_cc_nudge
                        : Constants.UTM_PARAM_CONFIG.utm_medium.message;
            } else if (template.communication_medium === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                utm_source = Constants.UTM_PARAM_CONFIG.utm_source.email;
                // For B2B, use b2b_cc_nudge as utm_medium, otherwise use email
                utm_medium =
                    businessSource === Constants.businessSource.B2B
                        ? Constants.UTM_PARAM_CONFIG.utm_medium.b2b_cc_nudge
                        : Constants.UTM_PARAM_CONFIG.utm_medium.email;
            }

            const shortendTrackingData = await this.utmTrackerService.generateUtmLink(
                renewalLink,
                leadId,
                lead.itms_ticket_id,
                utm_campaign,
                utm_source,
                utm_medium,
                utm_custom_params,
            );
            const shortLinkWithUtmParams = shortendTrackingData.shortnedUrl;
            const responseData = {
                trackingId: shortendTrackingData.trackingId,
                url: shortLinkWithUtmParams,
            };
            this.logger.debug(
                " CommonB2CCommunicationService ~ prepareRenewalLinkWithUtm ~ shortLinkWithUtmParams:",
                shortLinkWithUtmParams,
            );
            if (template.communication_medium === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                // motor whatsapp, share link with last unique digit of short urls
                if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                    const lastUrlSegment = shortLinkWithUtmParams?.split("/").pop();
                    this.logger.debug(" CommonB2CCommunicationService ~ prepareRenewalLinkWithUtm ~ lastUrlSegment:", {
                        lastUrlSegment,
                    });
                    responseData.url = lastUrlSegment;
                    return Promise.resolve(responseData);
                } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                    // health whatsapp, share link with last route of insurance url
                    // const appendUrl = "health-confirm-renewal?leadId=" + lead.lmw_mongo_id;
                    const appendUrl = "health-confirm-renewal?_bitly_redirection=true&leadId=" + lead.lmw_mongo_id;
                    responseData.url = appendUrl;
                    return Promise.resolve(responseData);
                }
            }
            // else return whole short url
            return Promise.resolve(responseData);
        } catch (err) {
            this.logger.error(" CommonB2CCommunicationService ~ prepareRenewalLinkWithUtm ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CCS007", MessageConstants.INTERNAL_ERROR));
        }
    }

    async fetchTemplates(productType: string, remaining_days: number) {
        try {
            const options: any = {
                sortOptions: { communication_medium: 1 },
            };
            const templates = await this.communicationConfigRepository.find(
                {
                    config_name: "T-" + remaining_days,
                    product_type: productType,
                    business_source: Constants.businessSource.B2C,
                    status: 1,
                },
                options,
            );
            return Promise.resolve(templates);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CCS008", MessageConstants.INTERNAL_ERROR, err));
        }
    }
}
