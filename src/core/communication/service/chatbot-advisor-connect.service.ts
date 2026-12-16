import { Injectable } from "@nestjs/common";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { RenewalChatbotAdvisorCommnicationRepository } from "../repositories/RenewalChatbotAdvisorCommnication.repository";
import { Constants } from "src/config/constants/constants";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { RenewalChatbotAdvisorConnectDto } from "../dto/communication.dto";
import { IRenewalChatbotAdvisorConnectData } from "../interfaces/communication.interface";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";

@Injectable()
export class ChatbotAdvisorConnectService {
    // This service is used for chatbot to advisor email communication
    constructor(
        private renewalChatbotAdvisorCommunication: RenewalChatbotAdvisorCommnicationRepository,
        private communicationApiService: CommunicationAPIService,
        private communicationConfigRepository: CommunicationConfigRepository,
    ) {}

    public async notifyAdvisor(query: RenewalChatbotAdvisorConnectDto) {
        try {
            const configFindCondition = {
                config_name: Constants.COMMUNICATION_CONFIG_NAME.RENEWAL_CHATBOT,
            };
            const commConfig = await this.communicationConfigRepository.findOne(configFindCondition);
            const configData = commConfig?.config_value;
            const commLead = await this.checkIfCommSuccess(query);
            if (commLead?.status === Constants.COMMUNICATION_STATUS.SUCCESS) {
                return Promise.resolve({ message: MessageConstants.RENEWAL_CHATBOT_MAIL_ALREADY_TRIGGERED });
            }
            const communicationBody = await this.prepareCommData(query, configData);
            const response = await this.communicationApiService.sendEmailCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                communicationBody,
                query.leadId,
            );
            let status = Constants.COMMUNICATION_STATUS.FAILED;
            if (response && response.statusCode === 200 && response.status === "T") {
                status = Constants.COMMUNICATION_STATUS.SUCCESS;
            }
            await this.updateOrInsertCommLead(commLead?._id, status, query, configData);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CACS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async checkIfCommSuccess(query: RenewalChatbotAdvisorConnectDto) {
        try {
            const findCondition = {
                lead_id: query.leadId,
                chatbot_query_key: query.queryKey,
                product_type: query?.product,
            };
            const commLead = await this.renewalChatbotAdvisorCommunication.findOneDoc(findCondition);
            return commLead;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CACS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async prepareCommData(
        query: RenewalChatbotAdvisorConnectDto,
        configData: IRenewalChatbotAdvisorConnectData,
    ) {
        try {
            const communicationBody = {
                GCD_CODE: query.gcdCode,
                query_name: configData[query.queryKey],
                case_type: query.caseType,
                case_value: query.caseValue,
                GCD_EMAIL_ID: query.partnerEmail,
            };
            const subject_variable = {
                GCD_CODE: query.gcdCode,
                query_name: configData[query.queryKey],
                case_type: query.caseType,
                case_value: query.caseValue,
            };
            const communicationData = {
                data: {
                    template_name: configData.TEMPLATE_NAME,
                    template_variable: JSON.stringify(communicationBody),
                    subject_variable: JSON.stringify(subject_variable),
                    to: JSON.stringify(configData.COMMUNICATION_CHATBOT_EMAIL_SENT_TO),
                    reference_type: configData.COMMUNICATION_EMAIL_REFERENCE_TYPE,
                    reference_id: configData.COMMUNICATION_EMAIL_REFERENCE_ID,
                    customer_uuid: configData.COMMUNICATION_EMAIL_CUSTOMER_UUID,
                },
                itms_ticket_id: query.leadId,
            };
            return communicationData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CACS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async updateOrInsertCommLead(
        _id: string,
        status: number,
        query: RenewalChatbotAdvisorConnectDto,
        configData: IRenewalChatbotAdvisorConnectData,
    ) {
        try {
            if (!_id) {
                const insertObject = {
                    status,
                    product_type: query?.product,
                    lead_id: query.leadId,
                    dealer_id: query.dealerId,
                    partner_email: query.partnerEmail,
                    chatbot_query_key: query.queryKey,
                    template_name: configData.TEMPLATE_NAME,
                    gcd_code: query.gcdCode,
                };
                await this.renewalChatbotAdvisorCommunication.createDoc(insertObject);
            } else if (status === Constants.COMMUNICATION_STATUS.SUCCESS) {
                const updateObject = {
                    $set: {
                        status,
                        chatbot_query_key: query.queryKey,
                    },
                };
                await this.renewalChatbotAdvisorCommunication.findByIdAndUpdate(_id, updateObject);
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CACS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
