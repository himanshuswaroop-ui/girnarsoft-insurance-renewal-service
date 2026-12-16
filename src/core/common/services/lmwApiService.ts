import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ILooseObject } from "src/helper/Utils";

@Injectable()
export class LmwApiService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrlHealth = Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL;
    private readonly baseUrlMotor = Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL;

    // ! Do not use this file, there are specific files motorLmwService for motor lmw and create for health if needed.
    // return booked leads
    async getLMWBookingStatus(data: any[], productType: string) {
        try {
            const leadIds = data.map((item) => item.visit_id);
            if (!leadIds.length) return [];
            const reqBody = { leadIds: leadIds };

            let thirdPartyRequest: ThirdPartyPostDto;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                thirdPartyRequest = {
                    apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.GET_BOOKED_LEADS.API_NAME,
                    url: this.baseUrlHealth + Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.GET_BOOKED_LEADS.URL,
                    body: reqBody,
                    leadId: null,
                    thirdPartyApiLogService: this.thirdPartyApiLogService,
                };
            } else {
                thirdPartyRequest = {
                    thirdPartyApiLogService: this.thirdPartyApiLogService,
                    apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.MOTOR_TICKET_STATUS.API_NAME,
                    url:
                        this.baseUrlMotor +
                        Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.MOTOR_TICKET_STATUS.URL,
                    body: leadIds,
                    leadId: null,
                };
            }
            const apiResponse: ILooseObject = await this.thirdPartyUtility.post2(thirdPartyRequest);
            return Promise.resolve(apiResponse);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LMWE001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
