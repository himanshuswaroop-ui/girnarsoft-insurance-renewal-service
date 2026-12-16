import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import {
    IRenewalHealthLmsRequest,
    IRenewalHealthLmsResponse,
    IRenewalHealthLmsLeadStepUpdateRequest,
    IRenewalHealthLmsVoicebotRequest,
} from "src/core/healthLead/interfaces/IRenewalHealthLmsLead";

@Injectable()
export class HealthRenewalLmsApiService {
    constructor(
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLog: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.RENEWAL_HEALTH_LMS.BASE_URL;
    private readonly headers = Constants.THIRD_PARTY_SERVICE_URL.RENEWAL_HEALTH_LMS.HEADERS;
    private readonly tpService = Constants.THIRD_PARTY_SERVICE_URL.RENEWAL_HEALTH_LMS.SERVICE;

    async createLeadInRenewalLms(
        moduleName: string,
        leadId = "",
        renewalLmsData: IRenewalHealthLmsRequest,
    ): Promise<IRenewalHealthLmsResponse> {
        try {
            const requestParams: ThirdPartyPostDto = {
                url: this.baseUrl + this.tpService.CREATE_LEAD.URL,
                body: renewalLmsData,
                leadId: leadId,
                headers: this.headers,
                thirdPartyApiLogService: this.thirdPartyApiLog,
                apiName: this.tpService.CREATE_LEAD.API_NAME,
                moduleName,
            };

            const apiResponse: IRenewalHealthLmsResponse = await this.thirdPartyUtility.post2(requestParams);
            if (apiResponse.statusCode === 200) {
                return apiResponse;
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RENEWAL_LMS002",
                    MessageConstants.LMS_API_FAILED,
                    apiResponse.data?.data?.message || "API call failed",
                ),
            );
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RENEWAL_LMS001", MessageConstants.LMS_API_FAILED, detail),
            );
        }
    }

    async updateLeadStepInRenewalLms(
        moduleName: string,
        leadId = "",
        renewalLmsData: IRenewalHealthLmsLeadStepUpdateRequest,
    ): Promise<IRenewalHealthLmsResponse> {
        try {
            const requestParams: ThirdPartyPostDto = {
                url: this.baseUrl + this.tpService.UPDATE_LEAD_STEP.URL,
                body: renewalLmsData,
                leadId: leadId,
                headers: this.headers,
                thirdPartyApiLogService: this.thirdPartyApiLog,
                apiName: this.tpService.UPDATE_LEAD_STEP.API_NAME,
                moduleName,
            };

            const apiResponse: IRenewalHealthLmsResponse = await this.thirdPartyUtility.post2(requestParams);
            if (apiResponse.statusCode === 200) {
                return apiResponse;
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RENEWAL_LMS003",
                    MessageConstants.FAILED_AT_LEAD_STEP_UPDATE,
                    apiResponse.data?.data?.message || "API call failed",
                ),
            );
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RENEWAL_LMS004",
                    MessageConstants.FAILED_AT_LEAD_STEP_UPDATE,
                    detail,
                ),
            );
        }
    }

    async processVoiceobotLeadInHealthLms(
        moduleName: string,
        leadId = "",
        voicebotData: IRenewalHealthLmsVoicebotRequest,
    ): Promise<IRenewalHealthLmsResponse> {
        try {
            const requestParams: ThirdPartyPostDto = {
                url: this.baseUrl + this.tpService.VOICEBOT_LEAD.URL,
                body: voicebotData,
                leadId: leadId,
                headers: this.headers,
                thirdPartyApiLogService: this.thirdPartyApiLog,
                apiName: this.tpService.VOICEBOT_LEAD.API_NAME,
                moduleName,
            };

            const apiResponse: IRenewalHealthLmsResponse = await this.thirdPartyUtility.post2(requestParams);
            if (apiResponse.statusCode === 200) {
                return apiResponse;
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RENEWAL_LMS005",
                    MessageConstants.LMS_API_FAILED,
                    apiResponse.data?.data?.message || "API call failed",
                ),
            );
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RENEWAL_LMS006", MessageConstants.LMS_API_FAILED, detail),
            );
        }
    }
}
