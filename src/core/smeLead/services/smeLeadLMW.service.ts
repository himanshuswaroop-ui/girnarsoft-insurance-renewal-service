import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ISMELeadDoc } from "../interfaces/smeLead.interface";
import { Constants } from "src/config/constants/constants";
import { ISMELeadLMWCommon } from "../interfaces/smeLeadLMW.interface";
import { v4 as uuidv4 } from "uuid";
import { ValidationUtility } from "src/lib/validationUtility.lib";

@Injectable()
export class SMELeadLMWService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    async createLeadOnLmw(lead: ISMELeadDoc) {
        try {
            const lmwLeadData = await this.prepareLeadData(lead);
            const lmwLeadPushResp = await this.sendLeadTOLMW(lmwLeadData, lead);
            return Promise.resolve(lmwLeadPushResp);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLMWS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async prepareLeadData(lead: ISMELeadDoc) {
        try {
            const smeCommonData = await this.prepareCommonSmeData(lead);
            // prepare product details if needed
            return Promise.resolve(smeCommonData);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLMWS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async prepareCommonSmeData(lead: ISMELeadDoc) {
        try {
            const data: ISMELeadLMWCommon = {
                source: lead?.source || "",
                subSource: lead?.sub_source || "",
                medium: lead.medium,
                productType: lead.productType,
                policyMode: lead?.policy_medium?.toLowerCase() || lead?.policy_mode?.toLowerCase() || "",
                startDate: "",
                endDate: "",
                channelIamId: lead.channel_iam_id,
                creatorIamId: lead.customer_iam_id,
                planType: "",
                businessType: "RENEW",
                proposerDetails: {
                    salutation: lead.proposerDetails.salutation,
                    firstName: lead.proposerDetails.firstName,
                    lastName: lead.proposerDetails?.lastName ? lead.proposerDetails.lastName : "",
                    dob: lead.proposerDetails?.dob ? lead.proposerDetails.dob : "",
                    age: lead.proposerDetails?.age ? lead.proposerDetails.age : 0,
                    gender: lead.proposerDetails?.gender ? lead.proposerDetails.gender : "",
                    mobile: lead.proposerDetails?.mobile ? String(lead.proposerDetails.mobile) : "", // Encrypted Mobile
                    email: lead.proposerDetails?.email ? lead.proposerDetails.email : "", // Encrypted Email
                },
                productDetails: lead.productDetails,
                insuredMembers: [
                    {
                        salutation: lead.proposerDetails.salutation,
                        firstName: lead.proposerDetails.firstName,
                        lastName: lead.proposerDetails?.lastName ? lead.proposerDetails.lastName : "",
                        dob: lead.proposerDetails?.dob ? lead.proposerDetails.dob : "",
                        age: lead.proposerDetails?.age ? lead.proposerDetails.age : 0,
                        gender: lead.proposerDetails?.gender ? lead.proposerDetails.gender : "",
                        relation: "",
                    },
                ],
                status: "leadGenerated",
                leadId: uuidv4(),
                // guid: "",
                insurerId: Number(lead.insurerId),
                maskedEmail: lead.email,
                maskedMobile: lead.mobile,
                communicationDetails: {
                    addressLine1: lead?.communicationDetails?.address1 ? lead.communicationDetails.address1 : "",
                    addressLine2: lead?.communicationDetails?.address2 ? lead.communicationDetails.address2 : "",
                    cityId: lead?.communicationDetails?.cityId ? Number(lead.communicationDetails.cityId) : 0,
                    stateId: lead?.communicationDetails?.stateId ? Number(lead.communicationDetails.stateId) : 0,
                    pincode: lead?.communicationDetails?.pincode ? lead.communicationDetails.pincode : 0,
                    cityName: "",
                    stateName: "",
                },
                subStatus: "",
                selectedQuotesResponse: {
                    planId: lead?.selectedQuotesResponse?.planId ? Number(lead?.selectedQuotesResponse?.planId) : 0,
                    planType: lead?.selectedQuotesResponse?.planName || "",
                    planName: lead?.selectedQuotesResponse?.planName || "",
                    insurerId: lead?.selectedQuotesResponse?.insurerId
                        ? Number(lead.selectedQuotesResponse.insurerId)
                        : 0,
                    sumInsured: lead?.selectedQuotesResponse?.sumInsured,
                },
                policyDetails: {
                    proposalNumber: "",
                    policyNumber: lead.prevPolicyDetails.policyNumber, // TODO: to be removed
                },
                previousItmsTicketId: lead.itms_ticket_id,
                prevPolicyDetails: {
                    sumInsured: lead?.selectedQuotesResponse.sumInsured,
                    planId: lead?.selectedQuotesResponse?.planId ? Number(lead?.selectedQuotesResponse?.planId) : 0,
                    planType: lead?.selectedQuotesResponse?.planName || "",
                    planName: lead?.selectedQuotesResponse?.planName || "",
                    insurerId: lead?.selectedQuotesResponse?.insurerId
                        ? Number(lead.selectedQuotesResponse.insurerId)
                        : 0,
                    insurerName: lead?.selectedQuotesResponse?.insurerName || "",
                    planSubName: lead?.selectedQuotesResponse?.planName || "",
                    proposalNumber: lead?.prevPolicyDetails?.proposal_no || "",
                    insurerProposalNumber: "",
                    policyNumber: lead?.prevPolicyDetails?.policyNumber
                        ? String(lead.prevPolicyDetails.policyNumber)
                        : "",
                    policyDocUrlId: lead?.prevPolicyDetails?.policy_doc_id,
                    bookingDate: lead?.prevPolicyDetails?.booking_date,
                    policyStartDate: lead.start_date,
                    policyEndDate: lead.end_date,
                    itms_ticket_id: lead.itms_ticket_id,
                    middleware_lead_id: lead.middleware_lead_id,
                },
            };
            return Promise.resolve(data);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLMWS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendLeadTOLMW(lmwLeadData: ISMELeadLMWCommon, lead: ISMELeadDoc) {
        try {
            const updatedProductUrl =
                Constants.THIRD_PARTY_SERVICE_URL.LMW_ORCHESTRATOR.SERVICE.CREATE_SME_REN_LEAD.URL.replace(
                    "{{product}}",
                    lead.productType,
                );

            const requestParams = {
                url: Constants.THIRD_PARTY_SERVICE_URL.LMW_ORCHESTRATOR.BASE_URL + updatedProductUrl,
                lead_id: lead.middleware_lead_id,
                body: lmwLeadData,
                headers: { "Content-type": "application/json" },
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.LMW_ORCHESTRATOR.SERVICE.CREATE_SME_REN_LEAD.API_NAME,
                leadId: lead.middleware_lead_id,
            };

            const response = await this.thirdPartyUtility.post2(requestParams);

            if (ValidationUtility.issetNested(response, "meta", "statusCode") && response.meta.statusCode === 200) {
                return Promise.resolve(response);
            }
            throw ResponseFormatter.getFormattedError(
                "SLMWS004",
                MessageConstants.LMW_LEAD_CREATION_FAILED,
                JSON.stringify(response),
            );
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLMWS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
