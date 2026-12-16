import moment = require("moment-timezone");
import { DateUtility } from "src/lib/dateUtility.lib";
import { Inject, Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { IHealthLeadDoc, IHealthRenewalLead } from "../interfaces/healthLead.interface";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { RenewalNoticeRepository } from "src/core/renewalNotice/repositories/renewalNoticeModule.repository";
import { IAdditionalRnData } from "src/core/renewalNotice/interfaces/renewalNoticeModule.interface";
@Injectable()
export class HealthLeadLMWService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private encryptionService: EncryptionService,
        private configRepository: ConfigRepository,
        private renewalNoticeRepository: RenewalNoticeRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async createLMWLead(data: IHealthLeadDoc) {
        try {
            if (ValidationUtility.isEmpty(data)) {
                throw ResponseFormatter.getFormattedError("HLMWS001", MessageConstants.INVALID_LEAD_DATA);
            }
            let bypassIandvalidations =
                data.creationData?.sub_source?.toUpperCase() === "IAND";

            const iAndObj = {
                itms_ticket_id: bypassIandvalidations ? "" : data.itms_ticket_id,
                visit_id: bypassIandvalidations ? "" : data.visit_id,
            };

            const dataFromITMS = Object.assign(data, iAndObj);

            if(Number(data?.isRbRequest) === 1){
                bypassIandvalidations = true;
            }

            const prevLeadLMWData = await this.fetchPrevLeadData(
                dataFromITMS.itms_ticket_id,
                dataFromITMS.visit_id,
                bypassIandvalidations,
            );

            const lmwRequestData: IHealthRenewalLead = await this.populateLeadData(
                dataFromITMS,
                prevLeadLMWData,
                bypassIandvalidations,
            );
            data.grace_period_details = dataFromITMS.grace_period_details;
            data.previous_policy_details = dataFromITMS.previous_policy_details;

            const lmwResponse = await this.callLmwAPIforRenewalLeadCreation(lmwRequestData, data.itms_ticket_id);
            lmwResponse.previous_policy_details = prevLeadLMWData; // prevLeadData.result.data;
            return lmwResponse;
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMWService ~ createLMWLead ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMWS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async callLmwAPIforRenewalLeadCreation(lmwRequestData: IHealthRenewalLead, itms_ticket_id: number) {
        try {
            const requestBody = {
                data: lmwRequestData,
                itms_ticket_id: itms_ticket_id,
            };
            const requestParams: ThirdPartyPostDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.CREATE_LEAD.URL,
                leadId: String(itms_ticket_id),
                body: requestBody,
                headers: { "Content-type": "application/json" },
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.CREATE_LEAD.API_NAME,
                timeout: 120000,
            };
            const response = await this.thirdPartyUtility.post2(requestParams);
            if (response?.result?.success[0] && !ValidationUtility.isEmpty(response.result.success[0])) {
                return Promise.resolve(response.result.success[0]);
            }
            throw ResponseFormatter.getFormattedError(
                "HLMWS013",
                MessageConstants.LMW_LEAD_CREATION_FAILED,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("callLmwAPIforRenewalLeadCreation", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMWS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async fetchPrevLeadData(ticket_id: number, visit_id: string, bypass: boolean) {
        try {
            const request = {
                itms_ticket_id: ticket_id,
                visit_id,
                bypass,
            };

            const requestParams: ThirdPartyPostDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.GET_DATA_BY_ITMS_TICKET_ID.URL,
                leadId: String(ticket_id),
                body: request,
                headers: { "Content-Type": "application/json" },
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.GET_DATA_BY_ITMS_TICKET_ID.API_NAME,
            };

            const response = await this.thirdPartyUtility.post2(requestParams);

            if (response?.result?.error) {
                throw ResponseFormatter.getFormattedError("HLMWS005", MessageConstants.DUPLICATE_LEAD_ON_LMW);
            }

            if (
                !ValidationUtility.issetNested(response, "result", "data") ||
                ValidationUtility.isEmpty(response?.result?.data)
            ) {
                throw ResponseFormatter.getFormattedError("HLMWS004", MessageConstants.PREVIOUS_DATA_NOT_FOUND_LMW);
            }

            return Promise.resolve(response.result.data);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMWService ~ fetchPrevLeadData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMWS006", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async setMasterData(leadData: IHealthRenewalLead, data: IHealthLeadDoc, insurer_slug: string, plan_id: string) {
        try {
            const policyEndDate =
                data?.policy_details?.policy_end_date || leadData?.groups?.[1]?.policy_details?.policy_end_date || "";
            let startDate = "";
            let endDate = "";
            const planData = data?.masterData[insurer_slug]?.[plan_id];
            const planDetails = planData?.insurers?.[0]?.planData?.[0];
            if (planData && planDetails) {
                const totalDays = planDetails?.renewalGracePeriod || 0;
                const remainingDays = totalDays > 0 ? totalDays - 1 : 0;
                if (policyEndDate) {
                    startDate = moment(policyEndDate).add(1, "days").format("YYYY-MM-DD");
                    endDate = moment(policyEndDate).add(remainingDays, "days").format("YYYY-MM-DD");
                }
                if (leadData.groups?.[1]) {
                    leadData.groups[1].payment.payment_offline_link = planDetails?.renewalRedirectionUrl || "";
                    leadData.groups[1].grace_period_details.days = planDetails?.renewalGracePeriod || 0;
                    leadData.groups[1].grace_period_details.start_date = startDate;
                    leadData.groups[1].grace_period_details.end_date = endDate;
                    leadData.groups[1].grace_period_details.is_integrate = planDetails?.isRenewalIntegrated || false;
                    leadData.groups[1].grace_period_details.before_expiry_period_day =
                        planDetails?.renewalGracePeriod || 0;
                }
            }
            data.grace_period_details = leadData?.groups?.[1]?.grace_period_details;
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMWService ~ setMasterData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "HLMWS007",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(detail),
                ),
            );
        }
    }

    async changeDealerCodesIfRequired(data: IHealthLeadDoc, prevLeadData: any) {
        try {
            const conditions = {
                config_name: Constants.DB_CONFIG_KEYS.HEALTH_LMW_DEALER_CHANGES,
            };
            const [configData]: any = await this.configRepository.find(conditions);
            if (configData?.config_value) {
                if (
                    data?.creationData?.source?.toUpperCase() === configData?.config_value.source ||
                    prevLeadData?.source?.toUpperCase() === configData?.config_value.source
                ) {
                    data.creationData.dealer_id = configData.config_value.update_dealer_id;
                    data.creationData.dealer_name = configData.config_value.update_dealer_name;
                }
            }
            return Promise.resolve(data);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMWService ~ changeDealerCodesIfRequired ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMWS009", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async populateLeadData(data: IHealthLeadDoc, prevLeadData: IHealthLeadDoc, bypass: boolean): Promise<any> {
        try {
            let prevLeadLmwData: any = this.sampleDataRenewal();
            if (bypass && data && data.member_details) {
                prevLeadLmwData.groups[1].member_details = data.member_details;
            } else {
                prevLeadLmwData = Object.assign(prevLeadLmwData, prevLeadData);
            }
            console.log("b2clead", data.isB2CLead);
            await this.changeDealerCodesIfRequired(data, prevLeadLmwData);

            const leadDataRenewal: IHealthRenewalLead = this.sampleDataRenewal();
            leadDataRenewal.visit_id = data.visit_id || "";
            leadDataRenewal.source = data.isB2CLead
                ? Constants.source.B2C
                : (data.creationData?.source ?? prevLeadLmwData?.source ?? "").toUpperCase();
            leadDataRenewal.sub_source = data.isB2CLead
                ? Constants.subSource.InsuranceDekho
                : leadDataRenewal.source === Constants.source.AGENCY
                ? Constants.subSource.POS
                : (data.creationData?.sub_source ?? prevLeadLmwData?.sub_source ?? "").toUpperCase();
            leadDataRenewal.medium = (data.creationData?.medium ?? prevLeadLmwData?.medium ?? "").toUpperCase();
            leadDataRenewal.first_name = data.proposer_details?.first_name ?? prevLeadLmwData?.first_name ?? "";
            leadDataRenewal.last_name = data.proposer_details?.last_name ?? prevLeadLmwData?.last_name ?? "";
            leadDataRenewal.gender = data.creationData?.gender ?? prevLeadLmwData?.gender ?? "";
            leadDataRenewal.email = data.proposer_details?.email ?? prevLeadLmwData?.email ?? "";
            leadDataRenewal.mobile = data.proposer_details?.mobile ?? prevLeadLmwData?.mobile ?? "";
            leadDataRenewal.health_sum_insured =
                data.order && data.order.order_details && data.order.order_details[1]?.sum_insured
                    ? Number(data.order.order_details[1].sum_insured)
                    : prevLeadLmwData && prevLeadLmwData.health_sum_insured
                    ? Number(prevLeadLmwData.health_sum_insured)
                    : 0;
            leadDataRenewal.sum_insured_title =
                data.order?.order_details[1]?.sum_insured_title ?? prevLeadLmwData?.sum_insured_title ?? "";
            leadDataRenewal.age = data.creationData?.age ?? prevLeadLmwData?.age ?? "";
            leadDataRenewal.city_id = data.communication_details?.city_id ?? prevLeadLmwData?.city_id ?? "";
            leadDataRenewal.city_name = data.communication_details?.city ?? prevLeadLmwData?.city_name ?? "";
            leadDataRenewal.state_id = data.creationData?.state_id ?? prevLeadLmwData?.state_id ?? "";
            leadDataRenewal.state_name = data.communication_details?.state ?? prevLeadLmwData?.state_name ?? "";
            leadDataRenewal.agent_id = data.creationData?.agent_id ?? prevLeadLmwData?.agent_id ?? "";
            leadDataRenewal.parent_id = data.creationData?.parent_id ?? prevLeadLmwData?.parent_id ?? "";
            leadDataRenewal.dealer_id = data.creationData?.dealer_id ?? prevLeadLmwData?.dealer_id ?? "";
            leadDataRenewal.dealer_name = data.creationData?.dealer_name ?? prevLeadLmwData?.dealer_name ?? "";
            leadDataRenewal.dealer_city = data.creationData?.dealer_city ?? prevLeadLmwData?.dealer_city ?? "";
            leadDataRenewal.pincode = data.communication_details?.pincode ?? prevLeadLmwData?.pincode ?? "";
            leadDataRenewal.step_name = "visit_created";
            leadDataRenewal.step_id = 0;
            leadDataRenewal.renewal_doc_url = data?.renewal_doc_url ?? "";
            leadDataRenewal.account_uuid = data?.account_uuid ?? "";
            leadDataRenewal.existing_disease = prevLeadLmwData?.existing_disease;

            for (const memKey in prevLeadLmwData.groups[1].member_details) {
                if (prevLeadLmwData.groups[1].member_details[memKey]) {
                    const member = prevLeadLmwData.groups[1].member_details[memKey];
                    member.bmi = member?.bmi ? member.bmi : 0;
                    const updatedMemberAge = member.dob
                        ? DateUtility.getDateDifference(moment(member.dob), moment(), "years")
                        : member.age;
                    member.age = Math.floor(Number(updatedMemberAge));
                }
            }
            for (const memKey in data.member_details) {
                if (data.member_details[memKey]) {
                    const member = data.member_details[memKey];
                    member.bmi = member?.bmi ? member.bmi : 0;
                    const updatedMemberAge = member.dob
                        ? DateUtility.getDateDifference(moment(member.dob), moment(), "years")
                        : member.age;
                    member.age = Math.floor(Number(updatedMemberAge));
                }
            }

            // groups common value udpate
            const groups = leadDataRenewal.groups;
            groups[1].member_details =
                Object.keys(data.member_details).length > Object.keys(prevLeadLmwData.groups[1].member_details).length
                    ? data.member_details
                    : prevLeadLmwData.groups[1].member_details;
            groups[1].selected_quotes = "";
            groups[1].questions = prevLeadLmwData.groups[1].questions;
            groups[1].question_answer = prevLeadLmwData.groups[1].question_answer;

            // visit details update
            const visitDetails = leadDataRenewal.groups[1].visit_details;
            visitDetails.insured_type =
                data.visit_details?.insured_type ?? prevLeadLmwData.groups?.[1]?.visit_details?.insured_type ?? "";
            visitDetails.max_gender =
                data.visit_details?.max_gender ?? prevLeadLmwData.groups?.[1]?.visit_details?.max_gender ?? "";
            visitDetails.max_age =
                data.visit_details?.max_age ?? prevLeadLmwData.groups?.[1]?.visit_details?.max_age ?? "";
            visitDetails.dob = data.visit_details?.dob ?? prevLeadLmwData.groups?.[1]?.visit_details?.dob ?? "";
            visitDetails.insured_member =
                data.visit_details?.insured_member ?? prevLeadLmwData.groups?.[1]?.visit_details?.insured_member ?? "";
            visitDetails.members =
                data.visit_details?.members ?? prevLeadLmwData.groups?.[1]?.visit_details?.members ?? "";
            visitDetails.max_age_child =
                data.visit_details?.max_age_child ?? prevLeadLmwData.groups?.[1]?.visit_details?.max_age_child ?? "";
            visitDetails.plan_type =
                data.visit_details?.plan_type ?? prevLeadLmwData.groups?.[1]?.visit_details?.plan_type ?? "";

            // nominee details udpate
            const nomineeDetails = leadDataRenewal.groups[1].nominee_details;
            let nomineeAge = 0;
            if (data.nominee_details?.age) {
                nomineeAge = Number(data.nominee_details?.age);
            } else if (prevLeadLmwData.groups?.[1]?.nominee_details?.age) {
                nomineeAge = Number(prevLeadLmwData.groups?.[1].nominee_details.age) + 1;
            }
            nomineeDetails.name =
                data.nominee_details?.name || prevLeadLmwData.groups?.[1]?.nominee_details?.name || "";
            nomineeDetails.mobile =
                data.nominee_details?.mobile || prevLeadLmwData.groups?.[1]?.nominee_details?.mobile || "";
            // nomineeDetails.age = data.nominee_details?.age ?? prevLeadLmwData.groups?.[1]?.nominee_details?.age ?? '';
            nomineeDetails.dob = data.nominee_details?.dob || prevLeadLmwData.groups?.[1]?.nominee_details?.dob || "";
            nomineeDetails.age = nomineeAge;
            nomineeDetails.address =
                data.nominee_details?.address || prevLeadLmwData.groups?.[1]?.nominee_details?.address || "";
            nomineeDetails.relationship_text =
                data.nominee_details?.relationship_text ||
                prevLeadLmwData.groups?.[1]?.nominee_details?.relationship_text ||
                "";
            nomineeDetails.relationship =
                data.nominee_details?.relationship || prevLeadLmwData.groups?.[1]?.nominee_details?.relationship || "";

            // proposer details prepare
            const proposerDetails = leadDataRenewal.groups[1].proposer_details;
            let proposerAge = 0;
            if (data.proposer_details?.age) {
                proposerAge = Number(data.proposer_details?.age);
            } else if (prevLeadLmwData.groups?.[1]?.proposer_details?.age) {
                const proposerAgeWithDob = prevLeadLmwData.groups[1].proposer_details?.dob
                    ? DateUtility.getDateDifference(
                          moment(prevLeadLmwData.groups[1].proposer_details?.dob),
                          moment(),
                          "years",
                      )
                    : 0;
                proposerAge = proposerAgeWithDob
                    ? Math.floor(Number(proposerAgeWithDob))
                    : Number(prevLeadLmwData.groups[1].proposer_details.age) + 1;
            }
            proposerDetails.proposer_type =
                data.proposer_details?.proposer_type ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.proposer_type ??
                "";
            proposerDetails.title =
                data.proposer_details?.title ?? prevLeadLmwData.groups?.[1]?.proposer_details?.title ?? "";
            proposerDetails.first_name =
                data.proposer_details?.first_name ?? prevLeadLmwData.groups?.[1]?.proposer_details?.first_name ?? "";
            proposerDetails.last_name =
                data.proposer_details?.last_name ?? prevLeadLmwData.groups?.[1]?.proposer_details?.last_name ?? "";
            proposerDetails.full_name =
                data.proposer_details?.full_name ?? prevLeadLmwData.groups?.[1]?.proposer_details?.full_name ?? "";
            proposerDetails.gender =
                data.proposer_details?.gender ?? prevLeadLmwData.groups?.[1]?.proposer_details?.gender ?? "";
            proposerDetails.mobile =
                data.proposer_details?.mobile ?? prevLeadLmwData.groups?.[1]?.proposer_details?.mobile ?? "";
            proposerDetails.email =
                data.proposer_details?.email ?? prevLeadLmwData.groups?.[1]?.proposer_details?.email ?? "";
            proposerDetails.dob =
                data.proposer_details?.dob ?? prevLeadLmwData.groups?.[1]?.proposer_details?.dob ?? "";
            // proposerDetails.age = data.proposer_details?.age ?? prevLeadLmwData.groups?.[1]?.proposer_details?.age ?? '';
            proposerDetails.age = proposerAge;
            proposerDetails.occupation =
                data.proposer_details?.occupation ?? prevLeadLmwData.groups?.[1]?.proposer_details?.occupation ?? "";
            proposerDetails.occupation_id =
                data.proposer_details?.occupation_id ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.occupation_id ??
                "";
            proposerDetails.pan_number =
                data.proposer_details?.pan_number ?? prevLeadLmwData.groups?.[1]?.proposer_details?.pan_number ?? "";
            proposerDetails.annual_income =
                data.proposer_details?.annual_income?.toString() ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.annual_income ??
                "";
            proposerDetails.aadhaar_number =
                data.proposer_details?.aadhaar_number ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.aadhaar_number ??
                "";
            proposerDetails.marital_status =
                data.proposer_details?.marital_status ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.marital_status ??
                "";
            proposerDetails.qualification =
                data.proposer_details?.qualification ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.qualification ??
                "";
            proposerDetails.qualification_code =
                data.proposer_details?.qualification_code ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.qualification_code ??
                "";
            proposerDetails.gst_number =
                data.proposer_details?.gst_number ?? prevLeadLmwData.groups?.[1]?.proposer_details?.gst_number ?? "";
            proposerDetails.relationship =
                data.proposer_details?.relationship ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.relationship ??
                "";
            proposerDetails.relationship_id =
                data.proposer_details?.relationship_id ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.relationship_id ??
                "";
            proposerDetails.weight =
                data.proposer_details?.weight ?? prevLeadLmwData.groups?.[1]?.proposer_details?.weight ?? "";
            proposerDetails.height_feet =
                data.proposer_details?.height_feet ?? prevLeadLmwData.groups?.[1]?.proposer_details?.height_feet ?? "";
            proposerDetails.height_inch =
                data.proposer_details?.height_inch ?? prevLeadLmwData.groups?.[1]?.proposer_details?.height_inch ?? "";
            proposerDetails.politically_exposed =
                data.proposer_details?.politically_exposed ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.politically_exposed ??
                "";
            proposerDetails.tnc_paperless =
                data.proposer_details?.tnc_paperless ??
                prevLeadLmwData.groups?.[1]?.proposer_details?.tnc_paperless ??
                "";
            proposerDetails.eia_type =
                data.proposer_details?.eia_type ?? prevLeadLmwData.groups?.[1]?.proposer_details?.eia_type ?? "";
            proposerDetails.eia_number =
                data.proposer_details?.eia_number ?? prevLeadLmwData.groups?.[1]?.proposer_details?.eia_number ?? "";
            proposerDetails.eia_value =
                data.proposer_details?.eia_value ?? prevLeadLmwData.groups?.[1]?.proposer_details?.eia_value ?? "";

            // payment data update
            const payment = leadDataRenewal.groups[1].payment;
            payment.payment_link = data.payment?.payment_link ?? "";
            payment.payment_expiry = data.payment?.payment_expiry ?? "";
            payment.ref_id = data.payment?.ref_id ?? "";

            // previous policy details
            const previousPolicyDetails = leadDataRenewal.groups[1].previous_policy_details;
            previousPolicyDetails.policy_number =
                data.order?.order_details?.[1]?.policy_number ??
                prevLeadLmwData.groups?.[1]?.policy_details?.policy_number ??
                "";
            previousPolicyDetails.proposer_number =
                data.order?.order_details?.[1]?.proposer_number ??
                prevLeadLmwData.groups?.[1]?.policy_details?.proposer_number ??
                "";
            previousPolicyDetails.policy_term =
                data.order?.order_details?.[1]?.policy_term ??
                prevLeadLmwData.groups?.[1]?.policy_details?.policy_term ??
                0;
            previousPolicyDetails.policy_issue_date =
                data.policy_details?.policy_issue_date ??
                prevLeadLmwData.groups?.[1]?.policy_details?.policy_issue_date;
            previousPolicyDetails.policy_start_date =
                data.policy_details?.policy_start_date ??
                prevLeadLmwData.groups?.[1]?.policy_details?.policy_start_date;
            previousPolicyDetails.policy_end_date =
                data.policy_details?.policy_end_date ?? prevLeadLmwData.groups?.[1]?.policy_details?.policy_end_date;
            previousPolicyDetails.file_name =
                data.policy_details?.file_name ?? prevLeadLmwData.groups?.[1]?.policy_details?.file_name ?? "";
            previousPolicyDetails.policy_booking_date =
                data.policy_details?.policy_booking_date ??
                prevLeadLmwData.groups?.[1]?.policy_details?.policy_booking_date;
            previousPolicyDetails.first_start_date =
                data.policy_details?.first_start_date ?? prevLeadLmwData.groups?.[1]?.policy_details?.first_start_date;
            previousPolicyDetails.insurer_logo = prevLeadLmwData.groups?.[1]?.selected_quotes?.insurer_logo ?? "";
            previousPolicyDetails.total_amount = prevLeadLmwData.order?.order_details?.[1]?.total_amount ?? 0;
            previousPolicyDetails.quote_amount = prevLeadLmwData.order?.order_details?.[1]?.quote_amount ?? 0;
            previousPolicyDetails.order_amount = prevLeadLmwData.order?.order_details?.[1]?.order_amount ?? 0;
            previousPolicyDetails.tax = prevLeadLmwData.order?.order_details?.[1]?.tax ?? 0;

            // communication details prepare
            const communicationDetails = leadDataRenewal.groups[1].communication_details;
            communicationDetails.address_1 =
                data.communication_details?.address_1 ??
                prevLeadLmwData.groups?.[1]?.communication_details?.address_1 ??
                "";
            communicationDetails.address_2 =
                data.communication_details?.address_2 ??
                prevLeadLmwData.groups?.[1]?.communication_details?.address_2 ??
                "";
            communicationDetails.pincode =
                data.communication_details?.pincode ??
                prevLeadLmwData.groups?.[1]?.communication_details?.pincode ??
                "";
            communicationDetails.area =
                data.communication_details?.area ?? prevLeadLmwData.groups?.[1]?.communication_details?.area ?? "";
            communicationDetails.area_code =
                data.communication_details?.area_code ??
                prevLeadLmwData.groups?.[1]?.communication_details?.area_code ??
                "";
            communicationDetails.city_id =
                data.communication_details?.city_id ??
                prevLeadLmwData.groups?.[1]?.communication_details?.city_id ??
                "";
            communicationDetails.city =
                data.communication_details?.city ?? prevLeadLmwData.groups?.[1]?.communication_details?.city ?? "";
            communicationDetails.state =
                data.communication_details?.state ?? prevLeadLmwData.groups?.[1]?.communication_details?.state ?? "";

            // order roor level value
            const order = leadDataRenewal.order;
            order.total_amount = 0;
            order.quote_amount = "";
            order.payment_status = false;
            order.payment_mode =
                "payment_mode" in data.order ? data.order?.payment_mode : prevLeadLmwData.order?.payment_mode;
            order.is_port = false;
            order.order_amount = "";
            order.tax = "";
            order.tax_type = "tax_type" in data.order ? data.order?.tax_type : prevLeadLmwData.order?.tax_type;

            // order details update
            const orderDetails = leadDataRenewal.order.order_details[1];
            orderDetails.insured_id =
                "insured_id" in data?.order?.order_details[1]
                    ? data.order.order_details[1].insured_id
                    : prevLeadLmwData?.order?.order_details[1]?.insured_id ?? "";
            orderDetails.insurer_name =
                "insurer_name" in data?.order?.order_details[1]
                    ? data.order.order_details[1].insurer_name
                    : prevLeadLmwData?.order?.order_details[1]?.insurer_name ?? "";
            orderDetails.insurer_slug =
                "insurer_slug" in data?.order?.order_details[1]
                    ? data.order.order_details[1].insurer_slug
                    : prevLeadLmwData?.order?.order_details[1]?.insurer_slug ?? "";
            orderDetails.plan =
                "plan" in data?.order?.order_details[1]
                    ? data.order.order_details[1].plan
                    : prevLeadLmwData?.order?.order_details[1]?.plan ?? "";
            orderDetails.plan_slug =
                "plan_slug" in data?.order?.order_details[1]
                    ? data.order.order_details[1].plan_slug
                    : prevLeadLmwData?.order?.order_details[1]?.plan_slug ?? "";
            orderDetails.plan_id =
                "plan_id" in data?.order?.order_details[1]
                    ? data.order.order_details[1].plan_id
                    : prevLeadLmwData?.order?.order_details[1]?.plan_id ?? "";
            orderDetails.type = Object.prototype.hasOwnProperty.call(data?.order?.order_details[1], "type")
                ? data.order.order_details[1].type
                : prevLeadLmwData?.order?.order_details[1]?.type ?? "";
            orderDetails.is_canceled =
                "is_canceled" in data?.order?.order_details[1]
                    ? data.order.order_details[1].is_canceled
                    : prevLeadLmwData?.order?.order_details[1]?.is_canceled ?? "";
            orderDetails.transaction_no = "";
            orderDetails.payment_status = false;
            orderDetails.total_amount = 0;
            orderDetails.quote_amount = "";
            orderDetails.order_amount = "";
            orderDetails.tax = "";
            orderDetails.policy_issued = false;
            orderDetails.policy_term = Object.prototype.hasOwnProperty.call(
                data?.order?.order_details[1],
                "policy_term",
            )
                ? data.order.order_details[1].policy_term
                : prevLeadLmwData?.order?.order_details[1]?.policy_term ?? "";
            orderDetails.sum_insured = Object.prototype.hasOwnProperty.call(
                data?.order?.order_details[1],
                "sum_insured",
            )
                ? data.order.order_details[1].sum_insured
                : prevLeadLmwData?.order?.order_details[1]?.sum_insured ?? "";
            orderDetails.sum_insured_title = Object.prototype.hasOwnProperty.call(
                data?.order?.order_details[1],
                "sum_insured",
            )
                ? data.order.order_details[1].sum_insured_title
                : prevLeadLmwData?.order?.order_details[1]?.sum_insured_title ?? "";
            orderDetails.deductible = "";
            orderDetails.proposer_number = "";
            orderDetails.payment_stage = "";
            orderDetails.base_product_id = Object.prototype.hasOwnProperty.call(
                data?.order?.order_details[1],
                "base_product_id",
            )
                ? data.order.order_details[1].base_product_id
                : prevLeadLmwData?.order?.order_details[1]?.base_product_id ?? "";
            orderDetails.payment_params = { extra_param1: "", extra_param2: "" };
            orderDetails.uw_decision = "";
            orderDetails.uw_decision_message = "";
            orderDetails.medical_status = Object.prototype.hasOwnProperty.call(
                data?.order?.order_details[1],
                "medical_status",
            )
                ? data.order.order_details[1].medical_status
                : prevLeadLmwData?.order?.order_details[1]?.medical_status ?? "";
            orderDetails.policy_number = Object.prototype.hasOwnProperty.call(
                data?.order?.order_details[1],
                "policy_number",
            )
                ? data.order.order_details[1].policy_number
                : "";
            orderDetails.message = "";
            orderDetails.transaction_time_stamp = "";

            // set master data from api
            const insurer_slug = data.order.order_details[1].insurer_slug;
            const plan_id = data.order.order_details[1].plan_id;
            await this.setMasterData(leadDataRenewal, data, insurer_slug, plan_id);

            data.previous_policy_details = leadDataRenewal.groups[1].previous_policy_details;
            data.existing_disease = prevLeadLmwData.existing_disease;

            // Perform Encryption in PII info
            let encryptObj: any = {};
            const maskedEmail = data.proposer_details?.email ?? "";
            const maskedPhone = data.proposer_details?.mobile ?? "";
            const maskedPhoneNominee = data.nominee_details?.mobile ?? "";

            if (data.proposer_details?.mobile && ValidationUtility.isMobile(data.proposer_details.mobile)) {
                encryptObj.mobile = data.proposer_details.mobile;
            }
            if (data.nominee_details?.mobile && ValidationUtility.isMobile(data.nominee_details.mobile)) {
                encryptObj.nominee_mobile = data.nominee_details.mobile;
            }
            if (data.proposer_details?.email && ValidationUtility.isEmail(data.proposer_details.email)) {
                encryptObj.email = data.proposer_details.email;
            }
            if (data.proposer_details?.pan_number && ValidationUtility.isPan(data.proposer_details.pan_number)) {
                encryptObj.pan_number = data.proposer_details.pan_number;
            }
            if (
                data.proposer_details?.aadhaar_number &&
                ValidationUtility.isAadhar(data.proposer_details.aadhaar_number)
            ) {
                encryptObj.aadhaar_number = data.proposer_details.aadhaar_number;
            }
            if (Object.keys(encryptObj).length > 0) {
                encryptObj = await this.encryptionService.getEncrypt(encryptObj, prevLeadLmwData.visit_id);
            }
            if (encryptObj && encryptObj.email) {
                leadDataRenewal.email = encryptObj.email;
                leadDataRenewal.groups[1].proposer_details.email = encryptObj.email;
                const maskedEmailValid = ValidationUtility.getMaskedEmail(maskedEmail);
                leadDataRenewal.email_masked = maskedEmailValid;
                leadDataRenewal.groups[1].proposer_details.email_masked = maskedEmailValid;
            }
            if (encryptObj && encryptObj.aadhaar_number) {
                leadDataRenewal.groups[1].proposer_details.aadhaar_number = encryptObj.aadhaar_number;
                if (encryptObj.aadhaar_number.masked) {
                    leadDataRenewal.groups[1].proposer_details.aadhaar_number_masked = encryptObj.aadhaar_number.masked;
                }
            }
            if (encryptObj && encryptObj.pan_number) {
                leadDataRenewal.groups[1].proposer_details.pan_number = encryptObj.pan_number;
                if (encryptObj.pan_number.masked) {
                    leadDataRenewal.groups[1].proposer_details.pan_number_masked = encryptObj.pan_number.masked;
                }
            }
            if (encryptObj && encryptObj.mobile) {
                leadDataRenewal.mobile = encryptObj.mobile;
                leadDataRenewal.groups[1].proposer_details.mobile = encryptObj.mobile;
                const maskedPhoneValid = ValidationUtility.getMaskedMobile(maskedPhone);
                leadDataRenewal.mobile_masked = maskedPhoneValid;
                leadDataRenewal.groups[1].proposer_details.mobile_masked = maskedPhoneValid;
            }
            if (encryptObj && encryptObj.nominee_mobile) {
                leadDataRenewal.groups[1].nominee_details.mobile = encryptObj.nominee_mobile;
                const maskedPhoneNomineeValid = ValidationUtility.getMaskedMobile(maskedPhoneNominee);
                leadDataRenewal.email_masked = maskedPhoneNomineeValid;
                leadDataRenewal.groups[1].nominee_details.mobile_masked = maskedPhoneNomineeValid;
            }
            return leadDataRenewal;
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMWService ~ populateLeadData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMWS008", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    private sampleDataRenewal(): IHealthRenewalLead {
        return {
            is_data_send_itms: 0,
            ip_address: "",
            source: "",
            sub_source: "",
            visit_id: "",
            medium: "",
            first_name: "",
            last_name: "",
            gender: "",
            email: "",
            mobile: "",
            email_masked: "",
            mobile_masked: "",
            health_sum_insured: 0,
            sum_insured_title: "",
            age: 0,
            city_id: 0,
            city_name: "",
            state_id: 0,
            state_name: "",
            agent_id: 0,
            parent_id: 0,
            dealer_id: 0,
            dealer_name: "",
            dealer_city: 0,
            pincode: 0,
            lead_hash: "",
            previous_insurer_slug: "",
            step_name: "",
            step_id: 0,
            policy_type: "Online",
            policy_mode: "Renewal",
            qr_code: "",
            isLatestRenewal: true,
            previous_itms_insurer_slug: "",
            existing_disease: {},
            groups: {
                1: {
                    is_proposer_submitted: false,
                    is_proposer_submitted_count: 0,
                    itms_ticket_id: 0,
                    itms_ticket_view_id: "",
                    status_id: 0,
                    sub_status_id: 0,
                    lms_lead_id: 0,
                    lms_status_id: 0,
                    lms_sub_status_id: 0,
                    isProposalCommon: false,
                    isPolicyCommon: false,
                    isDocCommon: false,
                    member_details: {
                        self: {
                            title: "",
                            first_name: "",
                            last_name: "",
                            gender: "",
                            age: 0,
                            dob: "",
                            type: "",
                            qualification: "",
                            qualification_code: "",
                            blood_group: "",
                            marital_status: "",
                            weight: 0,
                            height_feet: 0,
                            height_inch: 0,
                            height_cm: "",
                            bmi: "",
                            annual_income: "",
                            relationship: "",
                            occupation: "",
                            occupation_id: 0,
                            politically_exposed: 0,
                            passport_no: "",
                        },
                    },
                    visit_details: {
                        insured_type: "",
                        sum_insured: 0,
                        max_gender: "",
                        max_age: 0,
                        dob: "",
                        insured_member: "",
                        members: "",
                        max_age_child: 0,
                        plan_type: "",
                    },
                    selected_quotes: "",
                    questions: [],
                    question_answer: [],
                    nominee_details: {
                        name: "",
                        mobile: "",
                        mobile_masked: "",
                        age: "",
                        dob: "",
                        address: "",
                        relationship_text: "0",
                        relationship: "0",
                    },
                    proposer_details: {
                        proposer_type: 1,
                        title: "",
                        first_name: "",
                        last_name: "",
                        full_name: "",
                        gender: "",
                        mobile: 0,
                        email: "",
                        mobile_masked: "",
                        email_masked: "",
                        dob: "",
                        age: "",
                        occupation: "",
                        occupation_id: "",
                        pan_number: "",
                        pan_number_masked: "",
                        annual_income: "",
                        aadhaar_number: "",
                        aadhaar_number_masked: "",
                        marital_status: "",
                        qualification: "",
                        qualification_code: "",
                        gst_number: "",
                        relationship: "",
                        relationship_id: "",
                        weight: "",
                        height_feet: "",
                        height_inch: "",
                        politically_exposed: 0,
                        tnc_paperless: 0,
                        eia_type: 0,
                        eia_number: "",
                        eia_value: 0,
                    },
                    payment: {
                        payment_offline_link: "",
                        payment_link: "",
                        payment_expiry: "",
                        ref_id: "",
                    },
                    grace_period_details: {
                        days: 0,
                        start_date: "",
                        end_date: "",
                        is_integrate: false,
                        before_expiry_period_day: "",
                    },
                    previous_policy_details: {
                        policy_number: "",
                        proposer_number: "",
                        policy_term: 0,
                        policy_issue_date: "",
                        policy_start_date: "",
                        policy_end_date: "",
                        file_name: "",
                        policy_booking_date: "",
                        insurer_logo: "",
                        first_start_date: "",
                        total_amount: "",
                        quote_amount: "",
                        order_amount: "",
                        tax: "",
                    },
                    policy_details: {
                        policy_number: "",
                        proposer_number: "",
                        policy_term: 0,
                        policy_issue_date: "",
                        policy_start_date: "",
                        policy_end_date: "",
                        file_name: "",
                        policy_booking_date: "",
                    },
                    communication_details: {
                        address_1: "",
                        address_2: "",
                        pincode: "",
                        area: "",
                        area_code: "",
                        city_id: "",
                        city: "",
                        state: "",
                    },
                    step_logs: {
                        quote_listing: true,
                        plan_detail: true,
                        plan_selected: true,
                        insured_member: false,
                        communication: false,
                        medical: false,
                        nominee: false,
                        proposer_submit_success: false,
                        proposer_submit_fail: false,
                        payment_link_created: false,
                        payment_link_fail: false,
                        payment_callback: false,
                        payment_success: false,
                        payment_fail: false,
                        policy_doc_success: false,
                    },
                    api_response_logs: {
                        proposal_submit_api_response: "",
                        save_payment_gateway_data_api_response: "",
                        itms_api_response_log: "",
                        policy_doc_api_response: "",
                        itms_update_policy_api: "",
                        policy_doc_manual_api_response: "",
                        policy_doc_update_api_response: "",
                        connecto_api_response: "",
                        after_payment_status_update_by_itms_api_response: "",
                        after_payment_lms_add_api_response: "",
                        after_payment_status_update_by_lms_api_response: "",
                        after_payment_lms_update_api_response: "",
                        after_payment_status_update_to_itms_api_response: "",
                        itms_update_api_response_log: "",
                    },
                    is_payment_link: false,
                    itms_agent_id: 0,
                    itms_url: "",
                    sub_status_name: "",
                    status_name: "",
                },
            },
            order: {
                total_amount: 0,
                quote_amount: "",
                payment_status: false,
                payment_mode: "online",
                is_port: false,
                order_amount: "",
                tax: "",
                tax_type: "GST",
                order_details: {
                    1: {
                        insured_id: "",
                        insurer_name: "",
                        insurer_slug: "",
                        plan: "",
                        plan_slug: "",
                        plan_id: "",
                        type: "base",
                        is_canceled: false,
                        transaction_no: "",
                        payment_status: false,
                        total_amount: 0,
                        quote_amount: "",
                        order_amount: "",
                        tax: "",
                        policy_issued: false,
                        policy_term: 1,
                        sum_insured: 0,
                        sum_insured_title: "",
                        deductible: "",
                        proposer_number: "",
                        payment_stage: "",
                        base_product_id: "",
                        payment_params: {
                            extra_param1: "",
                            extra_param2: "",
                        },
                        uw_decision: "",
                        uw_decision_message: "",
                        medical_status: false,
                        policy_number: "",
                        message: "",
                        transaction_time_stamp: "",
                    },
                },
            },
            account_uuid: "",
            renewal_doc_url: "",
        };
    }

    async updateLMSIdInLMW(lead: IHealthLeadDoc, visit_id: string, lms_lead_id: number, renewal_lms_lead_id: number) {
        try {
            const body = {
                visit_id,
                lead_hash: String(lms_lead_id),
                renewal_lms_lead_id: String(renewal_lms_lead_id),
            };
            const requestParams: ThirdPartyPostDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.UPDATE_DATA_BY_ID.URL,
                body,
                leadId: String(lead.itms_ticket_id),
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.UPDATE_DATA_BY_ID.API_NAME,
            };

            const apiResponse = await this.thirdPartyUtility.post2(requestParams);
            if (ValidationUtility.isEmpty(apiResponse)) {
                throw ResponseFormatter.getFormattedError("HLMWS010", MessageConstants.EMPTY_RESPONSE);
            }
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadLMWService ~ updateLMSIdInLMW ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLMW011", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }
}
