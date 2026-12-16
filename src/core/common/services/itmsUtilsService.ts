import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";

@Injectable()
export class ItmsUtilsService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.UTILS_SERVICE_PROD.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.UTILS_SERVICE_PROD.SERVICE;

    async getShortendUrl(uniq_identifier: string, link: string) {
        try {
            const requestParams: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.URL_SHORTNER.API_NAME,
                url:
                    this.baseUrl +
                    Constants.THIRD_PARTY_SERVICE_URL.UTILS_SERVICE_PROD.SERVICE.URL_SHORTNER.URL +
                    `?url=${link}`,
                leadId: uniq_identifier,
            };
            const shortenedLink = await this.thirdPartyUtility.get2(requestParams);
            return Promise.resolve(shortenedLink?.url);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "ITMSUTILSE001",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(err),
                ),
            );
        }
    }
}
