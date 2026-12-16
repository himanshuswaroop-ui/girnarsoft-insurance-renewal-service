import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";

@Injectable()
export class DSTAPIService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly dstConfig = Constants.THIRD_PARTY_SERVICE_URL.DST_SERVICE;

    async createLead(requestBody: any, leadId: string, moduleName: string): Promise<any> {
        try {
            const params: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.dstConfig.SERVICE.DST_LEAD_PUSH.API_NAME,
                leadId,
                moduleName,
                url: this.dstConfig.BASE_URL + this.dstConfig.SERVICE.DST_LEAD_PUSH.URL,
                headers: this.dstConfig.HEADERS,
                body: requestBody,
            };
            return await this.thirdPartyUtility.post2(params);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DST001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
