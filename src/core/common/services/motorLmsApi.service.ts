import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";

@Injectable()
export default class MotorLmsApiService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    public async updateMobileEmail(updateData: any, lms_id: string) {
        try {
            const requestParams: ThirdPartyPostDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.UPDATE_MOBILE_EMAIL.URL,
                body: updateData,
                leadId: lms_id,
                headers: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.HEADERS,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.UPDATE_MOBILE_EMAIL.API_NAME,
            };

            const apiResponse = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(apiResponse);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLMS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async sendPreparedDataToLMS(lmsData: any) {
        try {
            const requestParams: ThirdPartyPostDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.CREATE_LEAD.URL,
                body: lmsData,
                leadId: String(lmsData.request_id || ""),
                headers: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.HEADERS,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.CREATE_LEAD.API_NAME,
            };

            const apiResponse = await this.thirdPartyUtility.post2(requestParams);
            return apiResponse;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLMS002", MessageConstants.LMS_API_FAILED, detail),
            );
        }
    }
}
