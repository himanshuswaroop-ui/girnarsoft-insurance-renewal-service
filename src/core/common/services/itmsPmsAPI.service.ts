import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { Logger } from "winston";
import { v4 as uuidv4 } from "uuid";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import {
    IPmsMotorPolicyList,
    IPmsMotorPolicyListResponse,
    IPmsPolicyCountReqParams,
    IPmsPolicyCountResponse,
} from "../interfaces/IItmsPmsAPI.interface";
import { ValidationUtility } from "src/lib/validationUtility.lib";

@Injectable()
export default class ItmsPmsAPIService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE;

    public async getMotorPolicylist(
        moduleName: string,
        reqParams: any,
        leadId = "",
        policyMedium?: string,
    ): Promise<IPmsMotorPolicyListResponse[]> {
        try {
            // SAFETY: ITMS request always carries getAll:"1". If no specific identifier is provided,
            // ITMS returns the ENTIRE motor-policy dataset, which is loaded + stringified into memory
            // and causes a heap OOM. Reject such unbounded calls at the source (protects every caller).
            const hasSpecificFilter =
                !ValidationUtility.isEmpty(reqParams?.registrationNumber) ||
                !ValidationUtility.isEmpty(reqParams?.policyNo) ||
                !ValidationUtility.isEmpty(reqParams?.requestedId) ||
                !ValidationUtility.isEmpty(reqParams?.engineNo) ||
                !ValidationUtility.isEmpty(reqParams?.chasisNo);
            if (!hasSpecificFilter) {
                this.logger.error("ItmsPmsAPIService ~ getMotorPolicylist ~ blocked unbounded getAll call", {
                    moduleName,
                    reqParams,
                });
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "ITMSPMS003",
                        MessageConstants.INVALID_RESPONSE,
                        "No specific identifier provided for ITMS motor policy lookup; refusing unbounded getAll request",
                    ),
                );
            }
            const correlationId = uuidv4();
            const requestData = this.prepareMotorPolicyRequestData(reqParams, policyMedium);
            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.GET_MOTOR_POLICY_LIST.API_NAME,
                url: this.baseUrl + this.tpServices.GET_MOTOR_POLICY_LIST.URL + correlationId,
                body: requestData,
                correlationId,
                leadId,
                moduleName,
            };
            const itmsRecords = await this.thirdPartyUtility.post2(thirdPartyRequest);
            // TEMP DIAGNOSTIC: detect unbounded ITMS getAll responses (empty filter -> entire dataset)
            const itmsRecordCount = Array.isArray(itmsRecords?.data) ? itmsRecords.data.length : -1;
            const mem = process.memoryUsage();
            this.logger.info("HEAP_MONITOR [itms:getMotorPolicylist:response]", {
                moduleName,
                filtersSent: (requestData as any)?.filters,
                recordCount: itmsRecordCount,
                heapUsed: `${Math.round(mem.heapUsed / 1024 / 1024)}MB`,
                rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
            });
            if (itmsRecords?.data) {
                return Promise.resolve(itmsRecords.data);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "ITMSPMS001",
                    MessageConstants.INVALID_RESPONSE,
                    JSON.stringify(itmsRecords),
                ),
            );
        } catch (err) {
            this.logger.error("ItmsPmsAPIService ~ getMotorPolicylist ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSPMS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async getPolicyCountData(
        moduleName: string,
        reqParams: IPmsPolicyCountReqParams,
        leadId = "",
    ): Promise<IPmsPolicyCountResponse> {
        try {
            let apiName = this.tpServices.MOTOR_ELIGIBLE_LEADS.API_NAME;
            let route = this.tpServices.MOTOR_ELIGIBLE_LEADS.URL;
            if (reqParams.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                apiName = this.tpServices.HEALTH_ELIGIBLE_LEADS.API_NAME;
                route = this.tpServices.HEALTH_ELIGIBLE_LEADS.URL;
            }
            const params = new URLSearchParams();
            if (reqParams.startDate) {
                params.append("startDate", reqParams.startDate);
            }
            if (reqParams.endDate) {
                params.append("endDate", reqParams.endDate);
            }
            if (reqParams.insurerId) {
                params.append("insurerId", reqParams.insurerId.toString());
            }
            const apiUrl = `${this.baseUrl}${route}?${params.toString()}`;
            const thirdPartyRequest: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName,
                url: apiUrl,
                leadId,
                moduleName,
                timeout: 120000,
            };

            const itmsResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            this.logger.debug("ItmsPmsAPIService ~ getPolicyCountData ~ itmsResponse:", { itmsResponse });
            if (itmsResponse?.data && !ValidationUtility.isEmpty(itmsResponse?.data)) {
                return Promise.resolve(itmsResponse.data);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "ITMSPMS003",
                    MessageConstants.INVALID_RESPONSE,
                    JSON.stringify(itmsResponse),
                ),
            );
        } catch (err) {
            this.logger.error("ItmsPmsAPIService ~ getPolicyCountData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSPMS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareMotorPolicyRequestData(reqParams: any, policyMedium?: string) {
        let requestData = {};
        try {
            const filters: IPmsMotorPolicyList = {
                ticketType: "7",
                getAll: "1",
            };
            if (reqParams.registrationNumber) {
                filters.registrationNumber = reqParams.registrationNumber;
            }
            if (reqParams.policyNo) {
                filters.policyNumber = reqParams.policyNo;
            }
            if (reqParams.requestedId) {
                filters.policyId = reqParams.requestedId;
            }
            if (reqParams.engineNo) {
                filters.engineNo = reqParams.engineNo;
            }
            if (reqParams.chasisNo) {
                filters.chasisNo = reqParams.chasisNo;
            }
            // bitly- { "product": "1", "productType": productType, "requestedId": ticket_id, }
            // dialer- { "requestedId": lead.itms_ticket_id, }
            // motorLead - { "registrationNumber": registrationNumber, }
            // rn - requestedId, policyNo, registrationNumber, engineNo, chasisNo
            // Set projection category based on policy medium
            let projectionCategory = '{"policy":1,"vehicle":1,"customer":1,"dealer":1}';
            if (policyMedium && policyMedium.toLowerCase() === "offline") {
                projectionCategory = '{"policy":1,"vehicle":1,"customer":1,"dealer":1,"offlineQuotes":1}';
            } else if (policyMedium && policyMedium.toLowerCase() === "online") {
                projectionCategory = '{"policy":1,"vehicle":1,"customer":1,"dealer":1,"onlineQuotes":1}';
            }

            requestData = {
                filters: JSON.stringify(filters),
                projectionCategory: projectionCategory,
                requestMedium: "RENEWAL",
                user: {
                    id: 794,
                    name: "Renewal",
                },
            };
            return requestData;
        } catch (err) {
            return requestData;
        }
    }

    public async pushSpecificLead(moduleName: string, reqParams: any, leadId = "") {
        try {
            const reqParam = {
                limit: 1,
                policyId: reqParams.itms_ticket_id, // expects ticket id
            };
            const thirdPartyRequest: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.MOTOR_PUSH_SPECIFIC_LEAD.API_NAME,
                url: this.baseUrl + this.tpServices.MOTOR_PUSH_SPECIFIC_LEAD.URL,
                body: reqParam,
                leadId,
                moduleName,
            };

            const itmsResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            return itmsResponse;
        } catch (err) {
            this.logger.error("ItmsPmsAPIService ~ pushSpecificLead ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSPMS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async pushMotorLeadForRecon(moduleName: string, ticketId: number, isOdLead: boolean, leadId = "") {
        try {
            const reqParam: any = {
                limit: 1,
                policyId: ticketId, // expects ticket id
            };
            if (isOdLead) {
                reqParam.odLeadsPush = true;
            }
            const thirdPartyRequest: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.MOTOR_PUSH_SPECIFIC_LEAD.API_NAME,
                url: this.baseUrl + this.tpServices.MOTOR_PUSH_SPECIFIC_LEAD.URL,
                body: reqParam,
                leadId,
                moduleName,
            };

            const itmsResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            return itmsResponse;
        } catch (err) {
            this.logger.error("ItmsPmsAPIService ~ pushMotorLeadForRecon ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSPMS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async pushSpecificLeadForHealth(moduleName: string, reqParams: any, leadId = "") {
        try {
            const data = {
                policyId: reqParams.itms_ticket_id,
                limit: 1,
            };
            const apiUrl = `${this.baseUrl}${this.tpServices.HEALTH_PUSH_SPECIFIC_LEAD.URL}`;
            const thirdPartyRequest: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.HEALTH_PUSH_SPECIFIC_LEAD.API_NAME,
                url: apiUrl,
                leadId,
                body: data,
                moduleName,
            };

            const itmsResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            return itmsResponse;
        } catch (err) {
            this.logger.error("ItmsPmsAPIService ~ pushSpecificLeadForHealth ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSPMS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async manualHealthTagging(newItmsId: number, prevItmsId: number, leadId = "") {
        try {
            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.MANUAL_HEALTH_TAGGING.API_NAME,
                url: this.baseUrl + this.tpServices.MANUAL_HEALTH_TAGGING.URL,
                headers: { "Content-Type": "application/json" },
                body: { prev_itms_id: prevItmsId, new_itms_id: newItmsId },
                leadId,
                moduleName: Constants.MODULE_NAMES.HEALTH_RENEWAL_TAGGING,
            };
            const response = await this.thirdPartyUtility.post2(thirdPartyRequest);
            return response;
        } catch (err) {
            this.logger.error("ItmsPmsAPIService ~ manualHealthTagging ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSPMS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async healthTaggingUpdate(ticketId: number) {
        try {
            const thirdPartyRequest: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.HEALTH_TAGGING_UPDATE.API_NAME,
                url: this.baseUrl + this.tpServices.HEALTH_TAGGING_UPDATE.URL,
                // only_failed: PMS re-runs tagging only if the ticket is still renewal_tagging = 2
                body: {
                    ticketId,
                    limit: 1,
                    day_ago: Constants.HEALTH_RENEWAL_TAGGING_REPUSH_DAY_AGO,
                    only_failed: 1,
                },
                leadId: String(ticketId),
                moduleName: Constants.MODULE_NAMES.HEALTH_RENEWAL_TAGGING,
            };
            return await this.thirdPartyUtility.get2(thirdPartyRequest);
        } catch (err) {
            this.logger.error("ItmsPmsAPIService ~ healthTaggingUpdate ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSPMS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async updateMotorLeadContact(
        moduleName: string,
        policyId: number,
        reqBody: { mobile?: string; email?: string },
        leadId = "",
    ) {
        try {
            const body: any = { policyId };
            if (reqBody.mobile) body.mobile = reqBody.mobile;
            if (reqBody.email) body.email = reqBody.email;

            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.UPDATE_LEAD_CONTACT.API_NAME,
                url: this.baseUrl + this.tpServices.UPDATE_LEAD_CONTACT.URL,
                body,
                leadId,
                moduleName,
            };
            const response = await this.thirdPartyUtility.post2(thirdPartyRequest);
            return response;
        } catch (err) {
            this.logger.error("ItmsPmsAPIService ~ updateMotorLeadContact ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSPMS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
