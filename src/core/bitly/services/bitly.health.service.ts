import { Injectable } from "@nestjs/common";
import { IBitlyData, IBitlyItmsResponse } from "../interfaces/bitly.interface";
import { BitlyRepository } from "../repositories/bitly.repository";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { BitlyFailedReason, BitlyStatusCode } from "../schema/bitly.schema";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { BitlyProcessQuery } from "../dto/bitly.dto";

@Injectable()
export class BitlyHealthService {
    constructor(
        private bitlyRepository: BitlyRepository,
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private healthLeadRepository: HealthLeadRepository,
    ) {}

    async processBitlyUrl(query: BitlyProcessQuery) {
        try {
            const data = await this.fetchBitlyData(query);
            await this.updateStatusToInProcess(data);

            const bitlyLmwItmsTaggingPromises = data.map((bitlyData: IBitlyData) =>
                this.bitlyLmwItmsTagging(bitlyData),
            );
            const bitlyLmwItmsTaggingResults = await Promise.allSettled(bitlyLmwItmsTaggingPromises);

            return Promise.resolve({ message: "Success", status: 200 });
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BHS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async bitlyLmwItmsTagging(data: IBitlyData) {
        try {
            const policyDetails = await this.getItmsPolicyDetails(data);
            if (!policyDetails) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("BHS007", MessageConstants.ITMS_NOT_FOUND_RESPONSE),
                );
            }

            await this.lmwItmsProcessing(
                data,
                policyDetails.itmsTicketId,
                policyDetails.policyNumber,
                policyDetails.planType,
            );
            return Promise.resolve("Success");
        } catch (e) {
            const updates = {
                $set: { status: BitlyStatusCode.FAILED, failed_reason: BitlyFailedReason.UNEXPECTED_ERROR },
            };
            await this.bitlyRepository.update(data._id, updates);
            await this.updateRenewalLead(data, BitlyStatusCode.FAILED, BitlyFailedReason.UNEXPECTED_ERROR);
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BHS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async fetchBitlyData(query: BitlyProcessQuery) {
        try {
            const options: any = {};
            const condition = {
                retry: { $lt: Constants.BITLY_CONFIG.BITLY_MAX_RETRY_COUNT },
                lob: Constants.PRODUCT_TYPE_MAPPING.health,
                status: { $in: [BitlyStatusCode.UNPICKED, BitlyStatusCode.FAILED] },
            };
            const limit = query?.limit ? query.limit : Constants.BITLY_CONFIG.HEALTH_BITLY_LIMIT_RATE;
            options.limit = limit;
            const data = await this.bitlyRepository.find(condition, {}, options);

            return data;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BHS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async updateStatusToInProcess(data: IBitlyData[]) {
        try {
            const ids = data.map((item: IBitlyData) => item._id);
            const updates = {
                status: BitlyStatusCode.IN_PROCESS,
                $inc: { retry: 1 },
            };
            const result = await this.bitlyRepository.updateMany(ids, updates);
            return result;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BHS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async getandUpdatePolicyDetailsFromItms(item: IBitlyData) {
        try {
            const policyNumber = item?.policy_number || "";
            const ticketId = item?.itms_ticket_id || "";
            let filters = "";
            if (ticketId) {
                filters = `{"ticketId":"${ticketId}"}`;
            } else if (policyNumber) {
                filters = `{"policyNumber":"${policyNumber}"}`;
            } else {
                // SAFETY: with no ticket id or policy number the ITMS filters would be empty, which can
                // return the entire dataset and OOM the pod. Mark the record failed and skip the call.
                const updates = {
                    $set: {
                        status: BitlyStatusCode.FAILED,
                        failed_reason: BitlyFailedReason.POLICY_NUMBER_TICKET_ID_MISSING,
                    },
                };
                await this.bitlyRepository.update(item._id, updates);
                await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.POLICY_NUMBER_TICKET_ID_MISSING);
                return null;
            }
            // const filters = `{"ticketId":"${ticketId}","policyNumber":"${policyNumber}"}`;
            const url =
                Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.HEALTH_FETCH_DETAILS.URL +
                "?filters=" +
                filters;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.HEALTH_FETCH_DETAILS.API_NAME,
                headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                leadId: String(ticketId),
                url,
            };

            const itmsResponse = await this.thirdPartyUtility.get2(params);
            if (itmsResponse?.records?.length === 0 || itmsResponse?.totalCount === 0) {
                const updates = {
                    $set: {
                        status: BitlyStatusCode.FAILED,
                        itms_response_get_details: MessageConstants.ITMS_NOT_FOUND_RESPONSE,
                        failed_reason: BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS,
                    },
                };
                await this.bitlyRepository.update(item._id, updates);
                await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS);
                return null;
            }

            if (itmsResponse?.records?.length > 1) {
                const updates = {
                    $set: {
                        status: BitlyStatusCode.FAILED,
                        itms_response_get_details: MessageConstants.BITLY_ITMS_MULTIPLE_LEAD_FOUND,
                        failed_reason: BitlyFailedReason.MULTIPLE_LEAD_FOUND_ON_ITMS,
                    },
                };
                await this.bitlyRepository.update(item._id, updates);
                await this.updateRenewalLead(
                    item,
                    BitlyStatusCode.FAILED,
                    BitlyFailedReason.MULTIPLE_LEAD_FOUND_ON_ITMS,
                );
                return null;
            }

            return itmsResponse;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BHS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async getItmsPolicyDetails(item: IBitlyData) {
        try {
            const policyNumber = item?.policy_number || "";
            const ticketId = item?.itms_ticket_id || "";
            if (ValidationUtility.isEmpty(ticketId) && ValidationUtility.isEmpty(policyNumber)) {
                const updates = {
                    $set: {
                        status: BitlyStatusCode.FAILED,
                        itms_response_get_details: MessageConstants.ITMS_NOT_FOUND_RESPONSE,
                        failed_reason: BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS,
                    },
                };
                await this.bitlyRepository.update(item._id, updates);
                await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS);
                return null;
            }

            const itmsResponse = await this.getandUpdatePolicyDetailsFromItms(item);
            if (!itmsResponse) {
                return null;
            }
            const itmsGetUpdates: IBitlyItmsResponse = {
                itms_response_get_details: MessageConstants.ITMS_GET_POLICY_SUCCESS_RESPONSE,
            };
            if (ValidationUtility.isEmpty(ticketId)) {
                itmsGetUpdates.itms_ticket_id = itmsResponse?.records[0]?.tId;
            }
            if (ValidationUtility.isEmpty(policyNumber)) {
                itmsGetUpdates.policy_number = itmsResponse?.records[0]?.policyNumber;
            }

            await this.bitlyRepository.update(item._id, { $set: itmsGetUpdates });
            return {
                itmsTicketId: itmsResponse?.records[0]?.tId,
                policyNumber: itmsResponse?.records[0]?.policyNumber,
                planType: itmsResponse?.records[0]?.planType,
            };
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BHS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async lmwItmsProcessing(item: IBitlyData, itmsTicketId: number, policyNumber: string, planType: string) {
        try {
            const res_itms = await this.updateBitlyOnItms(item, itmsTicketId, planType);
            const lmwResponse = await this.updateBitlyOnLmw(item, policyNumber);

            if (lmwResponse) {
                const updates = { $set: { status: BitlyStatusCode.SUCCESS } };
                await this.bitlyRepository.update(item._id, updates);
                await this.updateRenewalLead(item, BitlyStatusCode.SUCCESS);
            }
        } catch (error) {
            const updates = {
                $set: { status: BitlyStatusCode.FAILED, failed_reason: BitlyFailedReason.UNEXPECTED_ERROR },
            };
            await this.bitlyRepository.update(item._id, updates);
        }
    }

    async updateBitlyOnItms(item: IBitlyData, ticket_id: number, plan_type: string) {
        try {
            const body = {
                bitlyUrl: item.bitly_url,
                ticketId: ticket_id,
                planType: plan_type,
            };

            const params: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.UPDATE_BITLY_HEALTH.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.UPDATE_BITLY_HEALTH.URL,
                headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                body,
                leadId: String(item.itms_ticket_id),
            };

            const res_itms = await this.thirdPartyUtility.put(params);
            if (res_itms.status === "F") {
                const updatesItms = {
                    $set: {
                        status: BitlyStatusCode.FAILED,
                        failed_reason: BitlyFailedReason.ADD_BITLY_FAILED_ON_ITMS,
                        itms_response_add_bitly: res_itms.msg,
                    },
                };
                await this.bitlyRepository.update(item._id, updatesItms);
                await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.ADD_BITLY_FAILED_ON_ITMS);
                return false;
            }

            const updates = { $set: { itms_response_add_bitly: MessageConstants.ITMS_UPDATE_SUCESS_RESPONSE } };
            await this.bitlyRepository.update(item._id, updates);
            return res_itms;
        } catch (error) {
            const updates = {
                $set: {
                    status: BitlyStatusCode.FAILED,
                    itms_response_add_bitly: MessageConstants.UNEXPECTED_ERROR,
                    failed_reason: BitlyFailedReason.UNEXPECTED_ERROR,
                },
            };
            await this.bitlyRepository.update(item._id, updates);
            await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.UNEXPECTED_ERROR);
            return false;
        }
    }

    async updateBitlyOnLmw(item: IBitlyData, policyNumber: string) {
        try {
            const body = {
                policyNumber: policyNumber,
                bitlyUrl: item.bitly_url,
            };

            const params = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.UPDATE_BITLY.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.UPDATE_BITLY.URL,
                body,
                leadId: String(item.itms_ticket_id),
            };
            const lmwResponse = await this.thirdPartyUtility.put(params);

            if (!lmwResponse.result.success) {
                const updatesLmw = { $set: { lmw_response_add_bitly: MessageConstants.LMW_NOT_FOUND_RESPONSE } };
                await this.bitlyRepository.update(item._id, updatesLmw);
                await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.LEAD_NOT_FOUND_ON_LMW);
                return true;
            }
            const updates = { $set: { lmw_response_add_bitly: lmwResponse.result.message } };
            await this.bitlyRepository.update(item._id, updates);
            return lmwResponse;
        } catch (error) {
            const updates = {
                $set: {
                    status: BitlyStatusCode.FAILED,
                    lmw_response_add_bitly: MessageConstants.UNEXPECTED_ERROR,
                    failed_reason: BitlyFailedReason.UNEXPECTED_ERROR,
                },
            };
            await this.bitlyRepository.update(item._id, updates);
            await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.UNEXPECTED_ERROR);
            return false;
        }
    }

    public async updateRenewalLead(item: IBitlyData, status: number, failedResponse?: number) {
        try {
            if (failedResponse && item.retry < Constants.BITLY_CONFIG.BITLY_MAX_RETRY_COUNT - 1) {
                return;
            }
            const policyNumber = item?.policy_number;
            const itmsTicketId = item?.itms_ticket_id;

            const findCondition: any = {};

            if (itmsTicketId) {
                findCondition.itms_ticket_id = itmsTicketId;
            } else if (policyNumber) {
                findCondition["previous_policy_details.policy_number"] = policyNumber;
            } else {
                // SAFETY: without a ticket id or policy number, find({}) would load the ENTIRE health
                // lead collection into memory and OOM the pod. Skip the lookup entirely.
                return true;
            }

            const renewalLead = await this.healthLeadRepository.find(findCondition);

            if (renewalLead?.length === 1) {
                const bitlyType = item.doc_id === "auto_generated" ? "auto_generated" : "uploaded";
                let failedReason = "";

                if (failedResponse) {
                    failedReason = Object.keys(Constants.BITLY_CONFIG.BITLY_FAILED_REASON).find(
                        (key) => Constants.BITLY_CONFIG.BITLY_FAILED_REASON[key] === failedResponse,
                    );
                }
                let unsetObj = {};
                const setObject: any = {
                    ...(status === Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS && { bitly_url: item.bitly_url }),
                    [`bitly_status.${bitlyType}.status`]: status,
                };

                if (failedReason) {
                    setObject[`bitly_status.${bitlyType}.failure_reason`] = failedReason;
                } else {
                    unsetObj = {
                        [`bitly_status.${bitlyType}.failure_reason`]: 1,
                    };
                }

                await this.healthLeadRepository.updateById(renewalLead[0]._id, setObject, unsetObj);
            }

            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BHS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
