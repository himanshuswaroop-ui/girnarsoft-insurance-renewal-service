import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { IUlmsLeadRequest, IUlmsLeadResponse, IUlmsVoicebotRequest } from "../interfaces/IUlms.interface";

@Injectable()
export class UlmsService {
    constructor(
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLog: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.ULMS.BASE_URL;
    private readonly headers = Constants.THIRD_PARTY_SERVICE_URL.ULMS.HEADERS;
    private readonly tpService = Constants.THIRD_PARTY_SERVICE_URL.ULMS.SERVICE;

    async createLeadInUlms(moduleName: string, leadId = "", ulmsData: IUlmsLeadRequest): Promise<IUlmsLeadResponse> {
        try {
            const requestParams: ThirdPartyPostDto = {
                url: this.baseUrl + this.tpService.CREATE_LEAD.URL,
                body: ulmsData,
                leadId: leadId,
                headers: this.headers,
                thirdPartyApiLogService: this.thirdPartyApiLog,
                apiName: this.tpService.CREATE_LEAD.API_NAME,
                moduleName,
            };

            const apiResponse: IUlmsLeadResponse = await this.thirdPartyUtility.post2(requestParams);
            if (apiResponse.status === 200) {
                return apiResponse;
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ULMS002", MessageConstants.ULMS_API_FAILED, apiResponse.message),
            );
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ULMS001", MessageConstants.ULMS_API_FAILED, detail),
            );
        }
    }

    async processVoicebotLeadInMotorLms(
        moduleName: string,
        leadId = "",
        voicebotData: IUlmsVoicebotRequest,
    ): Promise<IUlmsLeadResponse> {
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

            const apiResponse: IUlmsLeadResponse = await this.thirdPartyUtility.post2(requestParams);
            if (apiResponse.status === 200) {
                return apiResponse;
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ULMS003", MessageConstants.ULMS_API_FAILED, apiResponse.message),
            );
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ULMS004", MessageConstants.ULMS_API_FAILED, detail),
            );
        }
    }

    async updateLeadContact(
        moduleName: string,
        body: { lead_id: number; mobile?: string; mobile_mask?: string; email?: string; email_mask?: string },
        leadId = "",
    ): Promise<IUlmsLeadResponse> {
        try {
            const requestParams: ThirdPartyPostDto = {
                url: this.baseUrl + this.tpService.UPDATE_LEAD_CONTACT.URL,
                body,
                leadId,
                headers: this.headers,
                thirdPartyApiLogService: this.thirdPartyApiLog,
                apiName: this.tpService.UPDATE_LEAD_CONTACT.API_NAME,
                moduleName,
            };
            const apiResponse: IUlmsLeadResponse = await this.thirdPartyUtility.post2(requestParams);
            if (apiResponse.status === 200) {
                return apiResponse;
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ULMS006", MessageConstants.ULMS_API_FAILED, apiResponse.message),
            );
        } catch (error: any) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ULMS005", MessageConstants.ULMS_API_FAILED, detail),
            );
        }
    }
}
