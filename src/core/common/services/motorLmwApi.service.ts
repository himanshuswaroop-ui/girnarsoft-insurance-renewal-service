import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto, ThirdPartyPatchDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { IGetLeadByParamData } from "../interfaces/IMotorLMWApiService.interface";
import { ServiceError } from "src/decorators/service-error.decorator";

@Injectable()
export class MotorLmwApiService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrlMotor = Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE;

    // return booked leads
    async getBookedLeads(moduleName: string, lmwLeadIds: string[], uniq_identifier = "") {
        try {
            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.MOTOR_TICKET_STATUS.API_NAME,
                url:
                    this.baseUrlMotor +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.MOTOR_TICKET_STATUS.URL,
                body: lmwLeadIds,
                leadId: uniq_identifier,
                moduleName,
            };

            const apiResponse = await this.thirdPartyUtility.post2(thirdPartyRequest);
            return Promise.resolve(apiResponse.data);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLMW001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // get motor lead details
    async getMotorLeadDetails(moduleName: string, leadId: string, reqMedium: string) {
        try {
            const filters = `?request_source=${reqMedium}&leadId=${leadId}`;
            const queryParams = {
                request_source: reqMedium,
                leadId: leadId,
            };
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.LEAD_DETAILS.API_NAME,
                // url: `${this.baseUrlMotor}${this.tpServices.LEAD_DETAILS.URL}${filters}`,
                url: `${this.baseUrlMotor}${this.tpServices.LEAD_DETAILS.URL}`,
                body: queryParams,
                leadId,
                moduleName,
            };

            const leadDetailsResponse = await this.thirdPartyUtility.get2(params);
            if (leadDetailsResponse.status === 200 && !ValidationUtility.isEmpty(leadDetailsResponse.data)) {
                return leadDetailsResponse.data;
            }
            throw ResponseFormatter.getFormattedError(
                "MLMW003",
                MessageConstants.LMW_FAILED_RESPONSE,
                JSON.stringify(leadDetailsResponse),
            );
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLMW002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getAllLeadByParamData(moduleName: string, reqParams: Partial<IGetLeadByParamData>, leadId: string) {
        try {
            const queryParams: IGetLeadByParamData = {
                is_renewal: 1,
            };

            if (reqParams.registration_number) {
                queryParams.registration_number = reqParams.registration_number;
            }
            if (reqParams.prevRequestId) {
                queryParams.prevRequestId = reqParams.prevRequestId;
            }
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.GET_LEAD_PARAM_DETAILS.API_NAME,
                url: `${this.baseUrlMotor}${this.tpServices.GET_LEAD_PARAM_DETAILS.URL}`,
                body: queryParams,
                leadId,
                moduleName,
            };

            const leadDetailsResponse = await this.thirdPartyUtility.get2(params);
            if (leadDetailsResponse.status === 200 && !ValidationUtility.isEmpty(leadDetailsResponse.data)) {
                return leadDetailsResponse.data;
            }
            throw ResponseFormatter.getFormattedError(
                "MLMW004",
                MessageConstants.LMW_FAILED_RESPONSE,
                JSON.stringify(leadDetailsResponse),
            );
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLMW003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async updateMobileEmail(reqBody: any, itmsId: string) {
        try {
            const thirdPartyUtility = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.CREALE_UPDATE_LEAD.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.CREALE_UPDATE_LEAD.URL,
                body: reqBody,
                leadId: itmsId,
            };
            const lmwResponse = await this.thirdPartyUtility.post2(thirdPartyUtility);
            return Promise.resolve(lmwResponse.data);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLMW004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async pushLeadToLmw(data: any) {
        try {
            const thirdPartyUtility: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.CREALE_UPDATE_LEAD.API_NAME,
                url: this.baseUrlMotor + this.tpServices.CREALE_UPDATE_LEAD.URL,
                body: data,
                leadId: data?.itms_ticket_id,
            };
            const lmwResponse = await this.thirdPartyUtility.post2(thirdPartyUtility);
            return lmwResponse;
        } catch (err) {
            return Promise.resolve({ error: JSON.stringify(err) });
        }
    }

    @ServiceError("MLMW005", "Offline Syncing to LMW Failed")
    public async offlineSyncCases(moduleName: string, reqParams: any, leadId = "") {
        const params: ThirdPartyPatchDto = {
            thirdPartyApiLogService: this.thirdPartyApiLogService,
            apiName: this.tpServices.OFFLINE_SYNCING.API_NAME,
            leadId,
            body: reqParams,
            url: this.baseUrlMotor + this.tpServices.OFFLINE_SYNCING.URL,
            moduleName,
        };

        const leadDetailsResponse = await this.thirdPartyUtility.patch(params);
        if (leadDetailsResponse?.data?.status) {
            return leadDetailsResponse.data;
        }
        throw ResponseFormatter.getFormattedError(
            "MLMW006",
            MessageConstants.LMW_FAILED_RESPONSE,
            JSON.stringify(leadDetailsResponse),
        );
    }

    @ServiceError("MLMW007", MessageConstants.LIFE_LEAD_PUSH_FAILED)
    public async addLifeRenewalLead(payload: any, leadId: string, moduleName = Constants.MODULE_NAMES.LIFE_LEAD) {
        const serviceConfig = this.tpServices.ADD_LIFE_RENEWAL_LEADS;
        const requestParams: ThirdPartyPostDto = {
            thirdPartyApiLogService: this.thirdPartyApiLogService,
            apiName: serviceConfig.API_NAME,
            url: this.baseUrlMotor + serviceConfig.URL,
            body: payload,
            headers: { "Content-Type": "application/json" },
            leadId,
            moduleName,
            timeout: 50000,
        };

        return await this.thirdPartyUtility.post2(requestParams);
    }

    @ServiceError("MLMW008", MessageConstants.LMW_FAILED_RESPONSE)
    public async updatePolicyDocumentLink(lmwMongoId: string, itmsTicketId: number, policyDocLink: string) {
        const requestParams: ThirdPartyPostDto = {
            thirdPartyApiLogService: this.thirdPartyApiLogService,
            apiName: this.tpServices.CREALE_UPDATE_LEAD.API_NAME,
            url: this.baseUrlMotor + this.tpServices.CREALE_UPDATE_LEAD.URL,
            body: {
                lead_id: lmwMongoId,
                policy_doc_link: policyDocLink,
            },
            leadId: String(itmsTicketId),
            timeout: 50000,
            moduleName: Constants.MODULE_NAMES.POLICY_DOCUMENT_SYNC,
        };
        return this.thirdPartyUtility.post2(requestParams);
    }

    @ServiceError("MLMW009", MessageConstants.LMW_FAILED_RESPONSE)
    public async updateLifePolicyDocumentLink(lmwMongoId: string, ticketId: number, policyDocPath: string) {
        const requestParams: ThirdPartyPostDto = {
            thirdPartyApiLogService: this.thirdPartyApiLogService,
            apiName: this.tpServices.UPDATE_LIFE_RENEWAL_LEAD.API_NAME,
            url: this.baseUrlMotor + this.tpServices.UPDATE_LIFE_RENEWAL_LEAD.URL,
            body: {
                lead_id: lmwMongoId,
                policy_doc_path: policyDocPath,
            },
            leadId: String(ticketId),
            timeout: 50000,
            moduleName: Constants.MODULE_NAMES.POLICY_DOCUMENT_SYNC,
        };
        return this.thirdPartyUtility.post2(requestParams);
    }
}
