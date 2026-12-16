import { Injectable } from "@nestjs/common";
import { ICommunicationQueueObj } from "../interfaces/communication.interface";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { CommunicationConfig } from "src/core/common/schema/communicationConfig.schema";
import { ICommunicationB2BData, ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";
import _ from "lodash";

@Injectable()
export class CommonB2BCommunicationsService {
    // This service is used for B2B communication to customers, used from motor and health module for complaince communication email
    constructor(
        private rabbitMqClient: RabbitMqClient,
        private communicationConfigRepository: CommunicationConfigRepository,
        private channelPartnerAPIService: ChannelPartnerAPIService,
    ) {}

    async prepareAndPushDataToQueue(leadData: ICommunicationB2BData, productType: string, configName: string) {
        try {
            const templates: ICommunicationConfig[] = await this.fetchTemplates(productType, configName);
            const response = this.prepareAndPushB2BCommunication(leadData, productType, templates);
            return Promise.resolve({ status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("B2B1001", MessageConstants.INTERNAL_ERROR, ""));
        }
    }

    async fetchTemplates(productType: string, configName: string) {
        try {
            const conditionObj = {
                config_name: configName,
                product_type: productType,
                business_source: Constants.businessSource.B2B,
            };
            const templates = await this.communicationConfigRepository.find(conditionObj);
            return Promise.resolve(templates);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("B2B1002", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    async prepareAndPushEmailObject(template: CommunicationConfig, lead: ICommunicationB2BData, productType: string) {
        try {
            const dataObj: any = await this.prepareDataObject(lead, template, productType);
            const emailObj: ICommunicationQueueObj = {
                product_type: productType,
                communication_medium: Constants.COMMUNICATION_MEDIUM.EMAIL,
                remaining_days: 45,
                itms_ticket_id: lead.itms_ticket_id,
                data: {
                    template_name: template?.config_value.template_name,
                    template_variable: JSON.stringify(dataObj),
                    to: JSON.stringify({
                        [lead?.customer_email]: lead?.customer_name,
                    }),
                    reference_type: productType,
                },
                business_source: Constants.businessSource.B2B,
                trackingId: "",
            };
            this.pushToQueue(emailObj);
            return Promise.resolve({ status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("B2B1002", MessageConstants.FAILED_AT_DATA_PREPRATION),
            );
        }
    }

    async prepareAndPushB2BCommunication(
        lead: ICommunicationB2BData,
        productType: string,
        templates: ICommunicationConfig[],
    ) {
        try {
            const leadsPushedToQueue: any[] = [];
            const responseObj = {
                lead_id: lead.itms_ticket_id,
                communicationQueueResponse: {},
            };
            const emailTemplate: ICommunicationConfig = _.find(templates, {
                communication_medium: Constants.COMMUNICATION_MEDIUM.EMAIL,
            });

            if (emailTemplate?.status) {
                await this.prepareAndPushEmailObject(emailTemplate, lead, productType);
                responseObj.communicationQueueResponse = { ...responseObj.communicationQueueResponse, email: true };
            } else {
                responseObj.communicationQueueResponse = { ...responseObj.communicationQueueResponse, email: false };
            }
            leadsPushedToQueue.push(responseObj);
            return leadsPushedToQueue;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("B2B1003", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    async pushToQueue(dataObj: any) {
        try {
            this.rabbitMqClient.producer(
                Constants.QUEUE_CONFIG.renewalCommunicationExchange,
                Constants.QUEUE_CONFIG.renewalCommunicationRoutingKey,
                dataObj,
            );
            return Promise.resolve({ status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            Promise.reject(ResponseFormatter.getFormattedError("B2B1004", MessageConstants.INTERNAL_ERROR));
        }
    }

    async prepareDataObject(lead: ICommunicationB2BData, template: ICommunicationConfig, productType: string) {
        try {
            const dealerObj: any = await this.getDealerInfo(lead);
            lead.partner_name = dealerObj.name;
            const dataObj = {};
            const mapping = template?.config_value?.template_variable_mapping;
            for (const key in mapping) {
                if (Object.prototype.hasOwnProperty.call(mapping, key)) {
                    const value = mapping[key];
                    dataObj[key] = lead[value];
                }
            }
            return Promise.resolve(dataObj);
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("B2B1005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getDealerInfo(leadData: ICommunicationB2BData) {
        try {
            const dealerInfo = await this.channelPartnerAPIService.getDealerDetailsV3(
                Constants.MODULE_NAMES.COMMUNICATION,
                { dealer_id: String(leadData.dealer_id) },
                String(leadData.itms_ticket_id),
            );
            return Promise.resolve(dealerInfo);
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("B2B1005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
