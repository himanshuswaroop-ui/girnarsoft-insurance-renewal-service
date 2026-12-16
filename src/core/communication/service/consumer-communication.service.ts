import { Inject, Injectable } from "@nestjs/common";
import { CommunicationsSMSRepository } from "../repositories/communication.sms.repository";
import { CommunicationsEmailRepository } from "../repositories/communication.email.repository";
import { ICommunicationLeadData, ICommunicationQueueObj } from "../interfaces/communication.interface";
import { Constants } from "src/config/constants/constants";
import { CommunicationsWhatsappRepository } from "../repositories/communication.whatsapp.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "src/core/common/services/whatsAppCommunication.service";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";

@Injectable()
export class CommunicationConsumerService {
    // This service is used for processing communication data from rabbitmq queue and sending to communication api
    constructor(
        private communicationsSMSRepository: CommunicationsSMSRepository,
        private communicationsWhatsappRepository: CommunicationsWhatsappRepository,
        private communicationsEmailRepository: CommunicationsEmailRepository,
        private communicationAPIService: CommunicationAPIService,
        private whatsAppCommunicationService: WhatsAppCommunicationService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async processConsumerData(communicationData: ICommunicationQueueObj) {
        try {
            const communicationType = communicationData.communication_medium;
            const data = await this.createAndProcessCommunicationData(communicationData, communicationType);

            if (data?.status === Constants.COMMUNICATION_STATUS.SUCCESS) {
                return Promise.resolve({
                    success: true,
                    responseData: data,
                });
            }
            if (data.retry >= Constants.RABBITMQ.RETRY_COUNT) {
                return Promise.resolve({
                    success: false,
                    responseData: communicationData,
                });
            }

            return Promise.resolve({
                success: true,
                responseData: data,
            });
        } catch (error) {
            this.logger.error("CommunicationConsumerService ~ processConsumerData ~ error:", error);
            return Promise.resolve({
                success: false,
                responseData: communicationData,
            });
        }
    }

    async createAndProcessCommunicationData(communicationData: ICommunicationQueueObj, communicationType: number) {
        try {
            if (communicationType === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                const commData = await this.checkandCreateLead(
                    communicationData,
                    this.communicationsWhatsappRepository,
                );
                if (commData?.status) {
                    await this.sendWhatsAppCommunication(communicationData, commData.data?._id);
                }
                return Promise.resolve(commData.data);
            } else if (communicationType === Constants.COMMUNICATION_MEDIUM.SMS) {
                const commData = await this.checkandCreateLead(communicationData, this.communicationsSMSRepository);
                if (commData?.status) {
                    await this.sendSMSCommunication(communicationData, commData.data?._id);
                }
                return Promise.resolve(commData.data);
            } else if (communicationType === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                const commData = await this.checkandCreateLead(communicationData, this.communicationsEmailRepository);
                if (commData?.status) {
                    await this.sendEmailCommunication(communicationData, commData.data?._id);
                }
                return Promise.resolve(commData.data);
            }
            return Promise.resolve({ status: 200, response: "Sent succesfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CCCS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async saveCommunicationLead(communicationData: ICommunicationQueueObj, commRepository: any) {
        try {
            const commData: ICommunicationLeadData = {
                _id: `${communicationData.product_type}_${communicationData.itms_ticket_id}_${communicationData.remaining_days}`,
                data: communicationData,
                status: Constants.COMMUNICATION_STATUS.IN_PROCESS,
                retry: 0,
                remaining_days: communicationData.remaining_days,
                product_type: communicationData.product_type,
                itms_ticket_id: communicationData.itms_ticket_id,
                business_source: communicationData.business_source,
                trackingId: communicationData.trackingId,
            };
            const res = await commRepository.create(commData);
            return Promise.resolve(res);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CCCS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async sendWhatsAppCommunication(communicationData: ICommunicationQueueObj, commLeadId: string) {
        try {
            const response: any = await this.whatsAppCommunicationService.sendWhatsAppCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                communicationData,
                String(communicationData.itms_ticket_id),
            );
            // if (communicationData.product_type === Constants.PRODUCT_TYPE_MAPPING.health) {
            //     response = await this.communicationAPIService.sendWhatsAppCommunicationHSM(Constants.MODULE_NAMES.COMMUNICATION, communicationData, String(communicationData.itms_ticket_id));
            // } else {
            //     response = await this.communicationAPIService.sendWhatsAppCommunication(Constants.MODULE_NAMES.COMMUNICATION, communicationData, String(communicationData.itms_ticket_id));
            // }
            let status = Constants.COMMUNICATION_STATUS.FAILED;
            if (response?.whatsapp_status?.SUCCESS_IDS?.length > 0) {
                status = Constants.COMMUNICATION_STATUS.SUCCESS;
            }
            const updateObj = {
                $set: {
                    status,
                    response,
                },
                $inc: {
                    retry: 1,
                },
            };
            await this.communicationsWhatsappRepository.update(commLeadId, updateObj);
            return Promise.resolve(response);
        } catch (error) {
            const updateObj = {
                $set: {
                    status: Constants.COMMUNICATION_STATUS.FAILED,
                    response: MessageConstants.INTERNAL_ERROR,
                },
                $inc: {
                    retry: 1,
                },
            };
            await this.communicationsWhatsappRepository.update(commLeadId, updateObj);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CCCS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async sendEmailCommunication(communicationData: ICommunicationQueueObj, commLeadId: string) {
        try {
            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                communicationData,
                String(communicationData.itms_ticket_id),
            );
            let status = Constants.COMMUNICATION_STATUS.FAILED;
            if (response && response.statusCode === 200 && response.status === "T") {
                status = Constants.COMMUNICATION_STATUS.SUCCESS;
            }
            const updateObj = {
                $set: {
                    status,
                    response,
                },
                $inc: {
                    retry: 1,
                },
            };
            await this.communicationsEmailRepository.update(commLeadId, updateObj);
            return Promise.resolve(response);
        } catch (error) {
            const updateObj = {
                $set: {
                    status: Constants.COMMUNICATION_STATUS.FAILED,
                    response: MessageConstants.INTERNAL_ERROR,
                },
                $inc: {
                    retry: 1,
                },
            };
            await this.communicationsEmailRepository.update(commLeadId, updateObj);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CCCS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async sendSMSCommunication(communicationData: ICommunicationQueueObj, commLeadId: string) {
        try {
            const response = await this.communicationAPIService.sendSMSCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                communicationData,
                String(communicationData.itms_ticket_id),
            );
            let status = Constants.COMMUNICATION_STATUS.FAILED;
            if (response && response.statusCode === 200 && response.status === "T") {
                status = Constants.COMMUNICATION_STATUS.SUCCESS;
            }
            const updateObj = {
                $set: {
                    status,
                    response,
                },
                $inc: {
                    retry: 1,
                },
            };
            await this.communicationsSMSRepository.update(commLeadId, updateObj);
            return Promise.resolve(response);
        } catch (error) {
            const updates = {
                $set: {
                    status: Constants.COMMUNICATION_STATUS.FAILED,
                    response: MessageConstants.INTERNAL_ERROR,
                },
                $inc: {
                    retry: 1,
                },
            };
            await this.communicationsSMSRepository.update(commLeadId, updates);

            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CCCS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async checkandCreateLead(communicationData: ICommunicationQueueObj, commRepository: any) {
        try {
            const conditionObj = {
                _id: `${communicationData.product_type}_${communicationData.itms_ticket_id}_${communicationData.remaining_days}`,
            };
            const commLeadObj: ICommunicationLeadData = await commRepository.find(conditionObj);
            let commLead: ICommunicationLeadData = {};
            if (
                commLeadObj[0]?.status === Constants.COMMUNICATION_STATUS.SUCCESS ||
                commLeadObj[0]?.status === Constants.COMMUNICATION_STATUS.IN_PROCESS
            ) {
                return {
                    status: false,
                    data: commLeadObj[0],
                };
            } else if (commLeadObj[0]?.status === Constants.COMMUNICATION_STATUS.FAILED) {
                return {
                    status: true,
                    data: commLeadObj[0],
                };
            } else {
                commLead = await this.saveCommunicationLead(communicationData, commRepository);
            }
            return {
                status: true,
                data: commLead,
            };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CCCS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async processDlqData() {
        return true;
    }
}
