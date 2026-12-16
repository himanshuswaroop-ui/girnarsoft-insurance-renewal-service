import { Inject, Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { IHealthLeadDoc } from "../interfaces/healthLead.interface";
import { HealthRenewalLmsApiService } from "src/core/common/services/healthRenewalLmsApi.service";
import { IRenewalHealthLmsRequest, IRenewalHealthLmsResponse } from "../interfaces/IRenewalHealthLmsLead";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";

@Injectable()
export class HealthLeadRenewalLMSService {
    constructor(
        private readonly healthRenewalLmsApiService: HealthRenewalLmsApiService,
        private readonly encryptionService: EncryptionService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly childGenderMapping = {
        son: "Male",
        daughter: "Female",
    };
    private readonly childKeys = ["child_1", "child_2", "child_3", "child_4", "son", "daughter", "dependent_child"];

    async pushLeadToRenewalLMS(
        lead: IHealthLeadDoc,
    ): Promise<{ renewal_lms_id: number; renewal_lms_response: IRenewalHealthLmsResponse }> {
        try {
            const renewalLmsData: IRenewalHealthLmsRequest = await this.prepareRenewalLmsPayload(lead);
            const apiResponse: IRenewalHealthLmsResponse = await this.healthRenewalLmsApiService.createLeadInRenewalLms(
                "HealthLeadRenewalLMS",
                String(lead.itms_ticket_id),
                renewalLmsData,
            );

            const renewal_lms_id = apiResponse.data?.data?.leadId || 0;
            return {
                renewal_lms_id,
                renewal_lms_response: apiResponse,
            };
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadRenewalLMSService ~ pushLeadToRenewalLMS ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRLMS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareRenewalLmsPayload(lead: IHealthLeadDoc): Promise<IRenewalHealthLmsRequest> {
        try {
            // Decrypt mobile and email if needed
            const encryptedResult = await this.getEncryptedData(lead);

            // Prepare member details
            const { gender_primary, spouse, self_relation, spouse_gender, spouse_age, childArray } =
                await this.prepareMemberDetails(lead);

            // Prepare customer name
            let customer_name = lead.proposer_details.first_name ? lead.proposer_details.first_name : "";
            if (lead.proposer_details.last_name) {
                customer_name += " " + lead.proposer_details.last_name;
            }

            const renewalLmsRequest: IRenewalHealthLmsRequest = {
                business:
                    lead?.creationData?.sub_source === Constants.subSource.FUSION
                        ? Constants.businessSource.FUSION
                        : lead?.isB2CLead
                        ? Constants.businessSource.B2C
                        : Constants.businessSource.B2B,
                gender_primary,
                insured_member: lead.visit_details.insured_type || "Individual",
                spouse,
                spouse_gender,
                spouse_age,
                sum_insured: String(
                    lead.order?.order_details[1]?.sum_insured
                        ? lead.order.order_details[1].sum_insured
                        : lead?.selected_quotes?.sum_insured
                        ? lead.selected_quotes.sum_insured
                        : lead.health_sum_insured || 0,
                ),
                customer_name,
                mobile_number: encryptedResult?.mobile ? encryptedResult.mobile : "",
                customer_email: encryptedResult?.email ? encryptedResult.email : "",
                age: lead.proposer_details.age ? lead.proposer_details.age : 0,
                pincode: lead.communication_details?.pincode ? lead.communication_details.pincode : "",
                child_count: childArray.length,
                childs: childArray,
                plan_type: lead.order?.order_details[1]?.type || "base",
                insurer_name: lead.order?.order_details[1]?.insurer_name || "",
                insurer_id: Number(lead.order?.order_details[1]?.insured_id) || 0,
                plan_name: lead.order?.order_details[1]?.plan || "",
                plan_id: Number(lead.order?.order_details[1]?.plan_id) || 0,
                premium: String(
                    lead.order?.order_details[1]?.total_amount
                        ? lead.order.order_details[1].total_amount
                        : lead.selected_quotes?.policy_premium
                        ? lead.selected_quotes.policy_premium
                        : 0,
                ),
                tenure: lead.order?.order_details[1]?.policy_term || 1,
                visit_id: lead.lmw_mongo_id,
                renewal_expiry_date: lead.previous_policy_details?.policy_end_date
                    ? lead.previous_policy_details.policy_end_date
                    : "",
                grace_period_days: lead?.grace_period_details?.days ? lead.grace_period_details.days : 30,
                previous_policy_no:
                    lead.previous_policy_details?.policy_number || lead.previous_policy_details?.proposer_number || "",
                first_start_date: lead.previous_policy_details?.first_start_date
                    ? lead.previous_policy_details.first_start_date
                    : "",
                previous_total_amount: lead.previous_policy_details?.total_amount
                    ? Number(lead.previous_policy_details.total_amount)
                    : 0,
                prev_request_id: String(lead.itms_ticket_id),
                dealer_id: lead.creationData?.dealer_id || 0,
                is_rb_lead: Number(lead?.isRbRequest) === 1 ? 1 : 0,
            };

            return renewalLmsRequest;
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadRenewalLMSService ~ prepareRenewalLmsPayload ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRLMS002", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    private async prepareMemberDetails(leadData: IHealthLeadDoc) {
        try {
            const childArray = [];
            let gender_primary = "";
            let spouse = "No";
            let self_relation = "";
            let spouse_gender = "";
            let spouse_relation = "";
            let spouse_age = 0;

            for (const memberKey in leadData.member_details) {
                if (leadData.member_details[memberKey]) {
                    const member: any = leadData.member_details[memberKey];
                    if (this.childKeys.includes(memberKey.toLowerCase())) {
                        const childGender =
                            "gender" in member && member.gender
                                ? member.gender
                                : "type" in member
                                ? this.childGenderMapping[member.type.toLowerCase()]
                                : "";
                        const childObj = {
                            age: "age" in member ? member.age : 0,
                            gender: childGender,
                        };
                        childArray.push(childObj);
                    } else if (
                        ["father", "mother", "dependent_parent", "mother_in_law", "father_in_law"].includes(
                            memberKey.toLowerCase(),
                        )
                    ) {
                        if (memberKey.toLowerCase() === "father" || member?.gender?.toLowerCase() === "male") {
                            gender_primary = "Male";
                            self_relation = "father";
                        }
                        if (memberKey.toLowerCase() === "mother" || member?.gender?.toLowerCase() === "female") {
                            if (!gender_primary) {
                                gender_primary = "Female";
                                self_relation = "mother";
                            } else {
                                spouse = "Yes";
                                spouse_gender = "Female";
                                spouse_relation = "mother";
                                spouse_age = member.age;
                            }
                        }
                    } else {
                        if (memberKey.toLowerCase() === "self") {
                            gender_primary = member.gender ? member.gender : leadData.proposer_details.gender;
                            // self_relation = "self"; // not needed
                        }
                        if (memberKey.toLowerCase() === "spouse") {
                            spouse = "Yes";
                            spouse_gender = member.gender;
                            spouse_age = member.age;
                            if (!gender_primary) {
                                gender_primary = member?.gender?.toLowerCase() === "female" ? "Male" : "Female";
                            }
                        }
                    }
                }
            }
            if (!gender_primary) {
                gender_primary = leadData.proposer_details?.gender ?? "Male";
            }
            return { gender_primary, spouse, self_relation, spouse_gender, spouse_age, childArray };
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadRenewalLMSService ~ prepareMemberDetails ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLRLMSS007", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    private async getEncryptedData(leadData: IHealthLeadDoc) {
        try {
            let encryptObj: any = {};
            const encryptedResult = {
                mobile: String(leadData.proposer_details.mobile),
                email: String(leadData.proposer_details.email),
            };
            if (
                leadData.proposer_details &&
                leadData.proposer_details.mobile &&
                ValidationUtility.isMobile(leadData.proposer_details.mobile)
            ) {
                encryptObj.mobile = leadData.proposer_details.mobile;
            }
            if (
                leadData.proposer_details &&
                leadData.proposer_details.email &&
                ValidationUtility.isEmail(leadData.proposer_details.email)
            ) {
                encryptObj.email = leadData.proposer_details.email;
            }

            if (Object.keys(encryptObj).length > 0) {
                encryptObj = await this.encryptionService.getEncrypt(encryptObj, String(leadData.itms_ticket_id));
                if (encryptObj.mobile) {
                    encryptedResult.mobile = encryptObj.mobile;
                }
                if (encryptObj.email) {
                    encryptedResult.email = encryptObj.email;
                }
            }
            return encryptedResult;
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadRenewalLMSService ~ getDecryptedData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLRLMSS007", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }
}
