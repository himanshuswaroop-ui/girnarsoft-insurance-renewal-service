import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyGetDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";

@Injectable()
export class AutoDbAPIService {
    constructor(
        private thirdPartyAPILogService: ThirdPartyApiLogService,
        private thirdPartyUtility: ThirdPartyUtility,
    ) {}

    public async getRtoDetails(moduleName: string, leadId: string, queryParams: any) {
        try {
            const baseUrl = Constants.THIRD_PARTY_SERVICE_URL.AUTO_DB.BASE_URL;
            const requestParams: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.AUTO_DB.SERVICE.GET_RTO_DETAILS.API_NAME,
                url: baseUrl + Constants.THIRD_PARTY_SERVICE_URL.AUTO_DB.SERVICE.GET_RTO_DETAILS.URL,
                body: queryParams,
                leadId,
                moduleName: moduleName,
            };
            const rtoDetails = await this.thirdPartyUtility.get2(requestParams);
            return Promise.resolve(rtoDetails.data);
        } catch (err) {
            return Promise.resolve(false);
        }
    }
}
