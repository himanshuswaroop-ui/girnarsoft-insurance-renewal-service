import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { IEmailCommData } from "../interfaces/ICommunication";

@Injectable()
export class CommunicationAPIService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.COMMUNICATION_SERVICE.BASE_URL;
    private readonly headers = Constants.THIRD_PARTY_SERVICE_URL.COMMUNICATION_SERVICE.HEADERS;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.COMMUNICATION_SERVICE.SERVICE;

    async sendWhatsAppCommunication(moduleName: string, communicationData: any, leadId = "") {
        try {
            const requestParams: ThirdPartyPostDto = {
                apiName: this.tpServices.SEND_WHATSAPP.API_NAME,
                url: this.baseUrl + this.tpServices.SEND_WHATSAPP.URL,
                headers: this.headers,
                body: communicationData.data,
                leadId,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                moduleName,
            };
            const response = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(response);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CAPIS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async sendWhatsAppCommunicationHSM(moduleName: string, communicationData: any, leadId: string) {
        try {
            const reqBody = {
                to: communicationData.data?.to,
                event_name: communicationData.data?.template_name,
                context_variables: communicationData.data?.data_attributes,
                company_handle: "917551196989",
                channel_type: "WA_INFOBIP",
            };

            const requestParams: ThirdPartyPostDto = {
                apiName: this.tpServices.SEND_WHATSAPP_HSM.API_NAME,
                url: this.baseUrl + this.tpServices.SEND_WHATSAPP_HSM.URL,
                headers: this.headers,
                body: reqBody,
                leadId,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                moduleName,
            };
            const response = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(response);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CAPIS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async sendEmailCommunication(moduleName: string, communicationData: IEmailCommData, leadId = "") {
        try {
            if (communicationData.data?.to?.includes("support@insurancedekho.com")) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "CAPIS004",
                        MessageConstants.SUPPORT_EMAIL_NOT_ALLOWED,
                        JSON.stringify(communicationData.data.to),
                    ),
                );
            }
            const requestParams: ThirdPartyPostDto = {
                apiName: this.tpServices.SEND_MAIL.API_NAME,
                url: this.baseUrl + this.tpServices.SEND_MAIL.URL,
                headers: this.headers,
                body: communicationData.data,
                leadId,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                moduleName,
            };
            const response = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(response);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CAPIS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async sendSMSCommunication(moduleName: string, communicationData: any, leadId = "") {
        try {
            const requestParams: ThirdPartyPostDto = {
                apiName: this.tpServices.SEND_SMS.API_NAME,
                url: this.baseUrl + this.tpServices.SEND_SMS.URL,
                headers: this.headers,
                body: communicationData.data,
                leadId,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                moduleName,
            };
            const response = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(response);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CAPIS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
