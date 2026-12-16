import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ValidationUtility } from "src/lib/validationUtility.lib";

@Injectable()
export class HealthLmwApiService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrlHealth = Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE;

    // return booked health leads form health lmw
    async getBookedLeads(moduleName: string, lmwLeadIds: any[], leadId = "") {
        try {
            if (!lmwLeadIds.length) return [];
            const reqBody = { leadIds: lmwLeadIds };

            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.GET_BOOKED_LEADS.API_NAME,
                url: this.baseUrlHealth + this.tpServices.GET_BOOKED_LEADS.URL,
                body: reqBody,
                leadId: leadId,
                moduleName,
            };

            const apiResponse = await this.thirdPartyUtility.post2(thirdPartyRequest);
            return Promise.resolve(apiResponse.result);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMW001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // get insurereOfflineLink
    async getRenewalLeads(moduleName: string, reqBody: any, leadId = "") {
        try {
            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.GET_RENEWAL_LEADS.API_NAME,
                url: this.baseUrlHealth + this.tpServices.GET_RENEWAL_LEADS.URL,
                body: reqBody,
                leadId: leadId,
                moduleName,
            };

            const apiResponse = await this.thirdPartyUtility.post2(thirdPartyRequest);
            return Promise.resolve(apiResponse.result?.data || []);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMW002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updatePolicyDocumentLink(lmwMongoId: string, itmsTicketId: number, policyDocumentLink: string) {
        try {
            const requestParams: ThirdPartyPostDto = {
                url: this.baseUrlHealth + this.tpServices.UPDATE_ANY_DATA.URL,
                body: {
                    visit_id: lmwMongoId,
                    policy_doc_url: policyDocumentLink,
                },
                leadId: String(itmsTicketId),
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.UPDATE_ANY_DATA.API_NAME,
                moduleName: Constants.MODULE_NAMES.POLICY_DOCUMENT_SYNC,
            };

            const response = await this.thirdPartyUtility.post2(requestParams);
            if (!response?.result?.visit_id) {
                throw ResponseFormatter.getFormattedError(
                    "HLMW003",
                    MessageConstants.POLICY_DOCUMENT_SYNC.LMW_UPDATE_FAILED,
                    JSON.stringify(response),
                );
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMW004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
