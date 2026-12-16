import { Inject, Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { IHealthCRMDoc, IHealthLeadDoc, IHealthLMSResponse } from "../interfaces/healthLead.interface";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";

@Injectable()
export class HealthLeadLMSService {
    constructor(
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLog: ThirdPartyApiLogService,
        private readonly encryptionService: EncryptionService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async pushRenewalLeadsToLMS(data: IHealthLeadDoc) {
        try {
            const crmPushData: IHealthCRMDoc = await this.createCrmData(data);

            const checkCrmValidation = await this.crmValidations(crmPushData);
            if (!checkCrmValidation.status) {
                throw ResponseFormatter.getFormattedError("HLMSS008", checkCrmValidation.message);
            }
            const sendToCrm: IHealthLMSResponse = await this.sendRenewalLeadToCrm(
                String(data.itms_ticket_id),
                crmPushData,
            );
            return Promise.resolve(sendToCrm);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMSService ~ pushRenewalLeadsToLMS ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMSS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendRenewalLeadToCrm(leadId: string, crmPushData: IHealthCRMDoc) {
        try {
            const requestParams: ThirdPartyPostDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMS.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMS.SERVICE.CREATE_LEAD.URL,
                body: crmPushData,
                leadId,
                thirdPartyApiLogService: this.thirdPartyApiLog,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMS.SERVICE.CREATE_LEAD.API_NAME,
            };

            const apiResponse = await this.thirdPartyUtility.post2(requestParams);
            if (apiResponse?.status === 200 && apiResponse?.payload?.lmsLeadId) {
                const LMSResponse: IHealthLMSResponse = {
                    lead_id: apiResponse.payload.lmsLeadId,
                    status: Constants.HEALTH_CRM_CONFIGS.SUCCESS_STATUS,
                };
                return Promise.resolve(LMSResponse);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "HLMSS009",
                    MessageConstants.LMS_API_FAILED,
                    JSON.stringify(apiResponse),
                ),
            );
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMSService ~ sendRenewalLeadToCrm ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMSS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async createCrmData(leadData: IHealthLeadDoc) {
        try {
            const { gender_primary, spouse, self_relation, spouse_gender, spouse_age, childArray } =
                await this.prepareMemberDetails(leadData);

            await this.getDecryptedData(leadData);

            let customer_name = leadData.proposer_details.first_name ? leadData.proposer_details.first_name : "";
            if (leadData.proposer_details.last_name) {
                customer_name += " " + leadData.proposer_details.last_name;
            }

            const crmRequest: IHealthCRMDoc = {
                product: Constants.PRODUCT_TYPE_MAPPING.health,
                business: Constants.businessSource.B2C,
                whatsAppOptIn: false,
                gender_primary,
                utm_source: "renewal",
                insured_member: leadData.visit_details.insured_type,
                spouse,
                self_relation,
                spouse_gender,
                spouse_age,
                assured_sum: leadData?.selected_quotes.sum_insured
                    ? leadData?.selected_quotes.sum_insured
                    : leadData.health_sum_insured
                    ? leadData.health_sum_insured
                    : 0,
                customer_name,
                mobile_number: leadData.proposer_details.mobile ? `${leadData.proposer_details.mobile}` : "",
                customer_email: leadData.proposer_details.email ? leadData.proposer_details.email : "",
                prefill: false,
                age: leadData.proposer_details.age ? leadData.proposer_details.age : 0,
                city_name: leadData.communication_details.city
                    ? leadData.communication_details.city
                    : leadData.city_name
                    ? leadData.city_name
                    : "",
                city_id: leadData.communication_details.city_id
                    ? leadData.communication_details.city_id
                    : leadData.city_id
                    ? leadData.city_id
                    : "",
                pincode: leadData.communication_details.pincode
                    ? leadData.communication_details.pincode
                    : leadData.pincode
                    ? leadData.pincode
                    : "",
                child_count: childArray.length,
                childs: childArray,
                digest: Constants.HEALTH_CRM_CONFIGS.LMS_DIGEST_KEY,
                existing_disease: leadData.existing_disease
                    ? leadData.existing_disease
                    : { value: false, questions: [] },
                agid: "",
                utm_medium: "",
                utm_campaign: "",
                aoi: "",
                ap: "",
                ci: "",
                cre: "",
                fid: "",
                lop: "",
                ma: "",
                mo: "",
                network: "",
                pl: "",
                ti: "",
                utm_device: "",
                utm_term: "",
                track: "",
                referrer: "",
                plan_type: leadData.order.order_details[1].type ? leadData.order.order_details[1].type : "",
                source: leadData.creationData.source ? leadData.creationData.source : "B2C",
                sub_source: leadData.creationData.sub_source ? leadData.creationData.sub_source : "INSURANCE-DEKHO",
                medium: leadData.creationData.medium ? leadData.creationData.medium : "INSURANCE-DEKHO",
                step: 4,
                is_verified: true,
                otpVerifiedSource: "",
                pageTemplateName: "",
                connectoid: "",
                browseeid: "",
                buying_period: "",
                allowedcheck: true,
                renewLead: true,
                insurer_name: leadData.order.order_details[1].insurer_name
                    ? leadData.order.order_details[1].insurer_name
                    : "",
                insurer_id: leadData.order.order_details[1].insured_id
                    ? leadData.order.order_details[1].insured_id
                    : "",
                plan_name: leadData.order.order_details[1].plan ? leadData.order.order_details[1].plan : "",
                plan_id: leadData.order.order_details[1].plan_id ? leadData.order.order_details[1].plan_id : "",
                cover: leadData.order.order_details[1].sum_insured ? leadData.order.order_details[1].sum_insured : 0,
                premium: leadData.order.order_details[1].total_amount
                    ? leadData.order.order_details[1].total_amount
                    : 0,
                tenure: leadData.order.order_details[1].policy_term ? leadData.order.order_details[1].policy_term : 1,
                visit_id: leadData.lmw_mongo_id,
                renewal_expiry_date: leadData.previous_policy_details.policy_end_date
                    ? leadData.previous_policy_details.policy_end_date.substring(0, 10)
                    : "",
                grace_period_days: leadData?.grace_period_details?.days ? leadData?.grace_period_details?.days : 0,
                previous_policy_no: leadData.previous_policy_details.policy_number
                    ? leadData.previous_policy_details.policy_number
                    : "",
                first_start_date: leadData.previous_policy_details.first_start_date
                    ? leadData.previous_policy_details.first_start_date.substring(0, 10)
                    : "NA",
                previous_total_amount: leadData.previous_policy_details.total_amount
                    ? leadData.previous_policy_details.total_amount
                    : 0,
            };
            return crmRequest;
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMSService ~ createCrmData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMSS004", MessageConstants.INTERNAL_ERROR, detail),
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

            const childKeys = ["child_1", "child_2", "child_3", "child_4", "son", "daughter", "dependent_child"];
            for (const memberKey in leadData.member_details) {
                if (leadData.member_details[memberKey]) {
                    const member = leadData.member_details[memberKey];
                    if (childKeys.includes(memberKey.toLowerCase())) {
                        const childObj = {
                            age: "age" in member ? member.age : 0,
                            gender: "gender" in member ? member.gender : "",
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
            this.logger.error("🚀 ~ HealthLeadLMSService ~ prepareMemberDetails ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMSS005", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    private async getDecryptedData(leadData: IHealthLeadDoc) {
        try {
            let decryptObj: any = {};
            if (
                leadData.proposer_details &&
                leadData.proposer_details.mobile &&
                !ValidationUtility.isMobile(leadData.proposer_details.mobile)
            ) {
                decryptObj.mobile = leadData.proposer_details.mobile;
            }
            if (
                leadData.proposer_details &&
                leadData.proposer_details.email &&
                !ValidationUtility.isEmail(leadData.proposer_details.email)
            ) {
                decryptObj.email = leadData.proposer_details.email;
            }

            if (Object.keys(decryptObj).length > 0) {
                decryptObj = await this.encryptionService.getDecrypt(decryptObj, String(leadData.itms_ticket_id));
                if (decryptObj && decryptObj.mobile) {
                    leadData.proposer_details.mobile = decryptObj.mobile;
                }
                if (decryptObj && decryptObj.email) {
                    leadData.proposer_details.email = decryptObj.email;
                }
            }
            return true;
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMSService ~ getDecryptedData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMSS006", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    private async crmValidations(crmPushData: IHealthCRMDoc) {
        try {
            let error = 0;
            let message = "";
            const requiredFields = Constants.HEALTH_CRM_CONFIGS.requiredFields;
            const correctDateFormat = Constants.HEALTH_CRM_CONFIGS.correctDateFormat;

            requiredFields.forEach((fieldName) => {
                if (!ValidationUtility.validateField(crmPushData, fieldName)) {
                    error = 1;
                    message += ` ${fieldName} is required`;
                }
            });

            correctDateFormat.forEach((fieldName) => {
                if (fieldName in crmPushData && ValidationUtility.validateDateFormat(fieldName)) {
                    error = 1;
                    message += ` ${fieldName} is in wrong format`;
                }
            });

            crmPushData.renewLead = true;
            crmPushData.utm_source = "renewal";
            return error ? { message, status: false } : { status: true };
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMSService ~ crmValidations ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMSS007", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }
}
