import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { IEventData } from "../interfaces/IFraudMitigation";

@Injectable()
export default class FraudMitigationService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    public async fireEventForWebengage(uuid: string, eventData: IEventData) {
        try {
            const fireEventResponse = await this.thirdPartyUtility.post2({
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.FRAUD_MITIGATION.SERVICE.FIRE_WEBENGAGE_EVENT.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.FRAUD_MITIGATION.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.FRAUD_MITIGATION.SERVICE.FIRE_WEBENGAGE_EVENT.URL,
                body: eventData,
                leadId: uuid,
            });
            if (fireEventResponse.status === 200) {
                return Promise.resolve(fireEventResponse);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "FMS001",
                    MessageConstants.INVALID_RESPONSE,
                    JSON.stringify(fireEventResponse),
                ),
            );
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("FMS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
