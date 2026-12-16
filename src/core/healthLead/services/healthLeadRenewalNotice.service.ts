import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";

@Injectable()
export class HealthLeadRenewalNoticeService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    async getRenewalNoticeUrl(itms_ticket_id: number) {
        try {
            const filters = `?itms_ticket_id=${itms_ticket_id}`;
            const url =
                Constants.THIRD_PARTY_SERVICE_URL.MASTER_UPLOADER.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.MASTER_UPLOADER.SERVICE.GET_S3URL.URL +
                filters;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MASTER_UPLOADER.SERVICE.GET_S3URL.API_NAME,
                leadId: String(itms_ticket_id),
                url,
            };
            const renewalNoticeS3Url = await this.thirdPartyUtility.get2(params);
            return renewalNoticeS3Url?.data || "";
        } catch (err) {
            return Promise.resolve("");
        }
    }
}
