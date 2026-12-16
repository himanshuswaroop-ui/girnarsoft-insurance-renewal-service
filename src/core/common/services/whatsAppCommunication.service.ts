import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";

@Injectable()
export class WhatsAppCommunicationService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.SPEAR_COMMUNICATION_SERVICE.BASE_URL;
    private readonly headers = Constants.THIRD_PARTY_SERVICE_URL.SPEAR_COMMUNICATION_SERVICE.HEADERS;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.SPEAR_COMMUNICATION_SERVICE.SERVICE;

    async sendWhatsAppCommunication(moduleName: string, communicationData: any, leadId: string) {
        try {
            const reqBody = {
                attachments: {},
                context: communicationData.data?.data_attributes,
                event: communicationData.data?.template_name,
                user_type: "direct",
                direct_mobile: communicationData.data?.to ? [communicationData.data.to] : [],
                direct_to: [],
                direct_cc: [],
                user_id: [],
            };

            const requestParams: ThirdPartyPostDto = {
                apiName: this.tpServices.SEND_COMMUNICATIONS.API_NAME,
                url: this.baseUrl + this.tpServices.SEND_COMMUNICATIONS.URL,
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
                ResponseFormatter.getFormattedError("WACS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
