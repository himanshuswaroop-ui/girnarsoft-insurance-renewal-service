import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ILooseObject } from "src/helper/Utils";
import { IFetchLifeBrokeragePayload } from "src/core/lifePersistencyIntegration/interfaces/lifePersistencyIntegration.interface";

@Injectable()
export class HealthQuoteEngineService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.QUOTES_ENGINE.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.QUOTES_ENGINE.SERVICE;

    async getHealthRenewalQuotes(requestData: any) {
        try {
            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.HEALTH_QUOTES.API_NAME,
                url: this.baseUrl + this.tpServices.HEALTH_QUOTES.URL,
                body: requestData,
                leadId: requestData.lead_id,
            };
            const apiResponse: ILooseObject = await this.thirdPartyUtility.post2(thirdPartyRequest);
            return Promise.resolve(apiResponse);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("QE001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async fetchLifeIntegrationBrokerageData(payload: IFetchLifeBrokeragePayload, leadId: string, moduleName: string) {
        try {
            const requestParams: ThirdPartyGetDto = {
                apiName: this.tpServices.LIFE_PERSISTENCY_BROKERAGE.API_NAME,
                url: this.baseUrl + this.tpServices.LIFE_PERSISTENCY_BROKERAGE.URL,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                body: payload,
                leadId,
                moduleName,
            };
            const response = await this.thirdPartyUtility.get2(requestParams);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPIPS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
