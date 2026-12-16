import { ValidationUtility } from "src/lib/validationUtility.lib";
import { MotorLeadDto } from "../dto/motorLead.dto";
import { ArrayUtility } from "src/lib/arrayUtility.lib";
import { Constants } from "src/config/constants/constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
// import { EncryptionService } from "src/core/common/services/encryption.service";
import { Inject, Injectable } from "@nestjs/common";
import { IMotorLeadDoc } from "../interfaces/motorLead.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { MotorLeadUtility } from "src/lib/motorLeadUtility.lib";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";

@Injectable()
export class MotorLeadLMWService {
    constructor(
        private thirdPartyAPILogService: ThirdPartyApiLogService,
        private thirdPartyUtility: ThirdPartyUtility,
        // private encryptionService: EncryptionService,
        private configRepository: ConfigRepository,
        private motorLeadRepository: MotorLeadRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private motorLeadUtility: MotorLeadUtility,
        private motorLmwApiService: MotorLmwApiService,
    ) {}

    async processLeadForLMW(data: MotorLeadDto) {
        try {
            const lmwSavedLead = await this.prepareLmwData(data);
            // Check if renewal lead already exists in LMW
            const existingLeadResponse = await this.checkRenewalLeadExists(String(data.itms_ticket_id), lmwSavedLead);
            if (existingLeadResponse) {
                return Promise.resolve(existingLeadResponse);
            }

            const lmwResponse = await this.pushLeadToLmw(lmwSavedLead, String(data.itms_ticket_id));
            return Promise.resolve(lmwResponse);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMWS001", MessageConstants.LMW_LEAD_CREATION_FAILED, detail),
            );
        }
    }

    async pushLeadToLmw(lmwSavedLead: any, leadId: string) {
        try {
            const thirdPartyUtility: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.CREALE_UPDATE_LEAD.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.CREALE_UPDATE_LEAD.URL,
                body: lmwSavedLead,
                leadId,
                timeout: 50000, // 50 seconds
            };
            const lmwResponse = await this.thirdPartyUtility.post2(thirdPartyUtility);
            return {
                lmwLead: lmwSavedLead,
                lmwResponse: lmwResponse,
            };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMWS009", MessageConstants.FAILED_PUSH_LMW, detail),
            );
        }
    }

    async prepareLmwData(data: MotorLeadDto) {
        try {
            const query = {
                config_name: "SOURCE_SUBSOURCE",
            };
            const [configData]: any = await this.configRepository.find(query);
            const sourceSubsource = configData?.config_value;
            const lmwSavedLead: any = {};
            let customerGender = data?.customer_gender;
            if (customerGender) {
                customerGender = customerGender.charAt(0).toUpperCase() + customerGender.slice(1).toLowerCase();
            }
            lmwSavedLead.current_step = "";
            lmwSavedLead.eligibleForLMS = data.eligibleForLMS;
            lmwSavedLead.request_id = data.itms_ticket_id ? data.itms_ticket_id : "";
            lmwSavedLead.mobile_number = data.mobile_number ? ValidationUtility.trim(data.mobile_number) : "";
            lmwSavedLead.customer_name = data.customer_name
                ? ValidationUtility.removeNameSalution(data.customer_name.trim())
                : "";
            lmwSavedLead.customer_first_name = data.customer_name.split(" ")[0] ? data.customer_name.split(" ")[0] : "";
            lmwSavedLead.customer_last_name = data.customer_name.split(" ")[1] ? data.customer_name.split(" ")[1] : "";
            lmwSavedLead.customer_type = data.customer_type ? data.customer_type : "I";
            lmwSavedLead.customer_email = data.customer_email ? data.customer_email.trim() : "";
            lmwSavedLead.registration_number = data.registration_number
                ? data.registration_number.toUpperCase().trim()
                : "";
            lmwSavedLead.registration_date = data.registration_date ? data.registration_date : "";
            lmwSavedLead.registration_year = data.registration_year ? data.registration_year : "";
            lmwSavedLead.manufacturing_date = data.manufacturing_date ? data.manufacturing_date : "";
            lmwSavedLead.manufacturing_year = data.manufacturing_year ? data.manufacturing_year : "";
            lmwSavedLead.central_make_id = data.central_make_id ? data.central_make_id : "";
            lmwSavedLead.central_make_name = data.central_make_name ? data.central_make_name : "";
            lmwSavedLead.central_model_id = data.central_model_id ? data.central_model_id : "";
            lmwSavedLead.central_model_name = data.central_model_name ? data.central_model_name : "";
            lmwSavedLead.central_version_id = data.central_version_id ? data.central_version_id : "";
            lmwSavedLead.central_version_name = data.central_version_name ? data.central_version_name : "";
            lmwSavedLead.vehicle_sub_category = data.vehicle_sub_category ? data.vehicle_sub_category : "";
            lmwSavedLead.vehicle_sub_type = data.vehicle_sub_type ? data.vehicle_sub_type : "";
            lmwSavedLead.fuel_type = data.fuel_type ? data.fuel_type : "";
            lmwSavedLead.seats = data.seats ? data.seats : "";
            lmwSavedLead.cc = data.cc ? data.cc : "";
            lmwSavedLead.gvw = data.gvw ? data.gvw : "";
            lmwSavedLead.remarks = data.remarks ? data.remarks : "";
            lmwSavedLead.rto_code = data.rto_code ? data.rto_code : "";
            lmwSavedLead.rto_name = data.rto_name ? data.rto_name : "";
            lmwSavedLead.renewal_doc_url = data.renewal_doc_url || "";
            lmwSavedLead.rto_city_id = data.rto_city_id ? data.rto_city_id : "";
            lmwSavedLead.rto_city_name = data.rto_city_name ? data.rto_city_name : "";
            lmwSavedLead.is_payment_before_proposal_journey = data.is_payment_before_proposal_journey
                ? data.is_payment_before_proposal_journey
                : 0;
            lmwSavedLead.kyc_status = data.kyc_status ? data.kyc_status : "";
            lmwSavedLead.lead_type = data.lead_type ? data.lead_type : "New";
            const formattedAddons = data?.pre_selectedAddons
                ?.map((addon) => {
                    return addon
                        .split("_")
                        .map((word: string, index: number) =>
                            index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1),
                        )
                        .join("");
                })
                .join(", ");
            lmwSavedLead.pre_selectedAddons = formattedAddons;
            lmwSavedLead.page_template_name = data.pageTemplateName ? data.pageTemplateName : "";
            lmwSavedLead.code = data.code ? data.code : undefined;
            lmwSavedLead.vehicle_category = Constants.vehicleCategoryMapping[data.vehicle_category?.toLowerCase()];

            if (
                data.lead_type &&
                ArrayUtility.isInArray(data.lead_type, [
                    Constants.businessType.ROLLOVER,
                    Constants.businessType.ROLLOVER_BREAK_IN,
                ])
            ) {
                lmwSavedLead.previous_insurer_id = data.previous_insurer_id ? data.previous_insurer_id : "";
                lmwSavedLead.previous_insurer_name = data.previous_insurer_name ? data.previous_insurer_name : "";
                lmwSavedLead.pyp_end_date = data.pyp_end_date
                    ? ValidationUtility.formDateInYYYYMMDD(data.pyp_end_date)
                    : "";

                lmwSavedLead.pyp_policy_expired = data.pyp_policy_expired ? data.pyp_policy_expired : "";
                lmwSavedLead.prev_ncb_percent = MotorLeadUtility.getCorrectNcbPercent(data);

                if (
                    data.lead_type.toLowerCase() === Constants.businessType.ROLLOVER_BREAK_IN.toLowerCase() &&
                    data.policy_exp_before_90_days > 0
                ) {
                    lmwSavedLead.prev_ncb_percent = "0";
                }

                if (
                    data.is_renewal === 0 &&
                    data.sub_source &&
                    ArrayUtility.isInArray(data.sub_source, [sourceSubsource.subSource.POS]) &&
                    data.lead_type &&
                    ArrayUtility.isInArray(data.lead_type, [Constants.businessType.ROLLOVER])
                ) {
                    lmwSavedLead.pyp_end_date = "";
                }
            } else {
                lmwSavedLead.previous_insurer_id = "";
                lmwSavedLead.previous_insurer_name = "";
                lmwSavedLead.pyp_end_date = "";
                lmwSavedLead.pyp_policy_expired = "";
                lmwSavedLead.prev_ncb_percent = "";
            }
            lmwSavedLead.prev_policy_type = JSON.parse(data?.filters)?.policyType
                ? JSON.parse(data?.filters)?.policyType
                : data?.prev_policy_type;
            lmwSavedLead.prev_idv = data.prev_idv;
            lmwSavedLead.prev_premium = data.prev_premium;
            lmwSavedLead.prev_ncb_percent_real = lmwSavedLead.prev_ncb_percent;
            lmwSavedLead.pyp_end_date_real = data.pyp_end_date;
            lmwSavedLead.previous_claim = data.previous_claim ? data.previous_claim : "No";
            lmwSavedLead.policy_expired = data.policy_expired ? data.policy_expired : "";
            lmwSavedLead.policy_exp_before_90_days = data.policy_exp_before_90_days;
            lmwSavedLead.selected_quote = data.selected_quote ? data.selected_quote : "";
            lmwSavedLead.filters = data.filters ? data.filters : {};
            lmwSavedLead.stage = data.lead_stage ? data.lead_stage : "";
            lmwSavedLead.status = "1";
            lmwSavedLead.sub_status = "0";
            lmwSavedLead.lms_ref_id = "";
            lmwSavedLead.lms_response = data.lms_response ? data.lms_response : "";

            lmwSavedLead.pushed_to_lms = "";
            lmwSavedLead.pushed_to_lms_by = "";
            lmwSavedLead.platform = ""; // data.platform ? data.platform : '';
            lmwSavedLead.device_id = ""; // data.device_id ? data.device_id : '';
            lmwSavedLead.user_ip = ""; // data.user_ip ? data.user_ip : '';
            lmwSavedLead.user_agent = ""; // data.user_agent ? data.user_agent : '';
            lmwSavedLead.user_host = ""; // data.user_host ? data.user_host : '';
            lmwSavedLead.utm_source = data.utm_source ? data.utm_source : "";
            lmwSavedLead.utm_campaign = data.utm_campaign ? data.utm_campaign : "";
            lmwSavedLead.utm_campaign_query_string = data.utm_campaign_query_string
                ? data.utm_campaign_query_string
                : "";
            lmwSavedLead.utm_medium = data.utm_medium ? data.utm_medium : "";
            lmwSavedLead.utm_otherinfoaboutlead = ""; // data.utm_otherinfoaboutlead ? data.utm_otherinfoaboutlead : '';
            lmwSavedLead.sessionid = ""; // data.sessionid ? data.sessionid : '';
            lmwSavedLead.browseeid = ""; // data.browseeid ? data.browseeid : '';
            lmwSavedLead.source = data.source ? data.source : "";
            lmwSavedLead.sub_source = data.sub_source ? data.sub_source : "";
            lmwSavedLead.medium = data.medium ? data.medium : "";
            lmwSavedLead.request_medium = data.medium ? data.medium : "";
            lmwSavedLead.updated_by = data.userid ? data.userid : "";
            lmwSavedLead.dealer_id = data.dealer_id ? data.dealer_id : "";
            lmwSavedLead.gcdCode = data.gcdcode ? data.gcdcode : "";
            lmwSavedLead.ref_dealer_id = data.refer_dealer_id ? data.refer_dealer_id : data.dealer_id;
            lmwSavedLead.customer_alt_mobile = data.customer_alt_mobile
                ? ValidationUtility.trim(data.customer_alt_mobile)
                : "";
            lmwSavedLead.verified_source = "";
            lmwSavedLead.is_qc_bypass = 0;
            lmwSavedLead.user_detail = {};
            lmwSavedLead.user_detail.is_qc_requested = 0;
            if (["rollover", "new"].includes(data.lead_type.toLowerCase())) lmwSavedLead.policy_exp_before_90_days = -1;

            lmwSavedLead.policy_type = data?.renewal_policy_type; //JSON.parse(data?.filters)?.policyType ? JSON.parse(data?.filters)?.policyType : data?.prev_policy_type;
            lmwSavedLead.previous_policy_type = JSON.parse(data?.filters)?.policyType
                ? JSON.parse(data?.filters)?.policyType
                : data?.prev_policy_type; // need to check this.
            lmwSavedLead.is_lpg_cng_kit = 0;
            lmwSavedLead.kit_type = "";
            lmwSavedLead.lpg_cng_kit_value = 0;
            lmwSavedLead.prev_policy_no = data.prev_policy_no ? data.prev_policy_no : "";
            lmwSavedLead.whatsapp_opt_in = data.whatsappOptIn ? data.whatsappOptIn : "No";
            lmwSavedLead.purpose = "";

            lmwSavedLead.decrypted_pi = {};
            lmwSavedLead.decrypted_pi.customer_email = "";
            lmwSavedLead.decrypted_pi.mobile_number = "";
            lmwSavedLead.user_detail.userid = data.userid;
            lmwSavedLead.user_detail.dealer_id = data.dealer_id;
            lmwSavedLead.user_detail.ref_dealer_id = data.refer_dealer_id ? data.refer_dealer_id : data.dealer_id;
            lmwSavedLead.user_detail.dealer_city_id = data.dealer_city_id;
            lmwSavedLead.proposal_detail = {};
            lmwSavedLead.proposal_detail.tp_policy_end_date = data.tp_policy_end_date;
            lmwSavedLead.tp_policy_end_date = data.tp_policy_end_date;
            lmwSavedLead.proposal_detail.tp_policy_insurer_id = data.tp_policy_insurer_id;
            lmwSavedLead.proposal_detail.tp_policy_no = data.tp_policy_number;
            lmwSavedLead.decrypted_pi.customer_email = data.customer_email_decrypted.trim();
            lmwSavedLead.decrypted_pi.mobile_number = data.mobile_number_decrypted;
            lmwSavedLead.user_detail.creatorType = data.creatorType;
            lmwSavedLead.bitly_url = data.bitly_url || "";

            if (!data.rto_city_id && data.rto_code) {
                const rtoDetail = await this.getRtoMasterDetail(data.rto_code, String(data.itms_ticket_id));
                if (rtoDetail) {
                    lmwSavedLead.rto_city_id = rtoDetail.cityId;
                    lmwSavedLead.rto_city_name = rtoDetail.city;
                }
            }

            if (!("tenant_id" in data) || !data.tenant_id) {
                const mosDetails = await this.fetchTenantData(
                    data.source,
                    data.sub_source,
                    String(data.itms_ticket_id),
                );
                data.tenant_id = mosDetails?.tenant?.id;
            }
            lmwSavedLead.tenant_id = data.tenant_id;
            lmwSavedLead.mobile_number = data.mobile_number;
            lmwSavedLead.customer_email = data.customer_email;
            lmwSavedLead.mobile_number_decrypted = String(data.mobile_number_decrypted);
            lmwSavedLead.customer_email_decrypted = data.customer_email_decrypted;
            lmwSavedLead.creatorIamId = data.user_uuid;
            lmwSavedLead.is_renewal = 1;
            lmwSavedLead.customer_gender = customerGender;
            lmwSavedLead.is_company_car = data.customer_type === "O" ? 1 : 0;

            if (data?.eligibleForLMS) {
                const maskedPolicyDbCondition = {
                    config_name: Constants.DB_CONFIG_KEYS.LMS_MASKED_POLICY_DOC_MAPPING,
                };
                const [maskedPolicyConfig] = await this.configRepository.find(maskedPolicyDbCondition);
                const maskedPolicyConfigValue = maskedPolicyConfig?.config_value;
                const previousInsurerIdStr = String(data.previous_insurer_id);

                const isS3PypDoc = Boolean(data?.policy_doc_link?.includes("amazonaws.com"));
                if (maskedPolicyConfigValue?.insurer_ids[previousInsurerIdStr] && isS3PypDoc) {
                    lmwSavedLead.policy_doc_link = data?.masked_policy_doc_link ?? "";
                } else {
                    lmwSavedLead.policy_doc_link = data?.policy_doc_link ?? "";
                }
            } else {
                lmwSavedLead.policy_doc_link = data?.policy_doc_link ?? "";
            }

            return Promise.resolve(lmwSavedLead);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMWS008", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async updateLeadInLMW(data: IMotorLeadDoc) {
        try {
            let updateBody;
            if (data.lms_lead_id !== 0 && data.eligibleForLMS) {
                updateBody = {
                    lead_id: data.lmw_mongo_id,
                    lms_ref_id: data.lms_lead_id,
                    lms_response: data.lms_response,
                };
            } else {
                updateBody = {
                    lead_id: data.lmw_mongo_id,
                    pos_detail: {
                        token: data.pos_token,
                        pushed_renewel: 1,
                    },
                };
            }
            const thirdPartyUtility = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.CREALE_UPDATE_LEAD.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.CREALE_UPDATE_LEAD.URL,
                body: updateBody,
                leadId: String(data.itms_ticket_id),
                timeout: 50000, // 50 seconds
            };
            const lmwResponse = await this.thirdPartyUtility.post2(thirdPartyUtility);
            return lmwResponse;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MLLMWS002",
                    MessageConstants.LMS_POS_LEADID_TAGGING_FAILED,
                    detail,
                ),
            );
        }
    }

    async getRtoMasterDetail(rto_code: string, lead_id: string) {
        try {
            const thirdPartyRequest: ThirdPartyGetDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.RTO_DETAILS.URL +
                    rto_code,
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                leadId: lead_id,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.RTO_DETAILS.API_NAME,
            };
            const rtoResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            if (!rtoResponse || !rtoResponse.data) {
                throw ResponseFormatter.getFormattedError("MLLMWS010", MessageConstants.RTO_API_ERROR);
            }
            return rtoResponse.data[0];
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMWS003", MessageConstants.RTO_API_ERROR, detail),
            );
        }
    }

    async fetchTenantData(source: string, subSource: string, lead_id: string) {
        try {
            const thirdPartyRequest: ThirdPartyGetDto = {
                url: `${
                    Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.SERVICE.TENANT_DETAILS.URL
                }?source=${source}&subSource=${subSource}`,
                leadId: lead_id,
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.SERVICE.TENANT_DETAILS.API_NAME,
            };
            const tenantResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            if (!tenantResponse || !tenantResponse.data) {
                throw ResponseFormatter.getFormattedError("MLLMWS011", MessageConstants.TENANT_API_FAILED);
            }
            return tenantResponse.data;
        } catch (error) {
            console.log("Error while fetching Tenant Data");
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMWS004", MessageConstants.TENANT_API_FAILED, detail),
            );
        }
    }

    // async updateMobileAndEmail(lead: MotorLeadDto, response: MotorLeadDto) {
    //     try {
    //         const leadRecords = await this.fetchRecordsFromLMW(lead.registration_number, String(lead.itms_ticket_id));
    //         const encryptObj: any = {};
    //         const encryptedMobile = lead?.mobile_number;
    //         const encryptedEmail = lead?.customer_email;
    //         let decryptedEmail = lead?.customer_email_decrypted;
    //         if (Constants.renewalInvalidMobileNumbers.includes(encryptedMobile)) {
    //             for (const record of leadRecords) {
    //                 const currentMobileEncrypted = record?.mobile_number;
    //                 if (currentMobileEncrypted && (!Constants.renewalInvalidMobileNumbers.includes(currentMobileEncrypted))) {
    //                     encryptObj.mobile = currentMobileEncrypted;
    //                     break;
    //                 }
    //             }
    //         }

    //         if (Constants.renewalInvalidEmail.includes(encryptedEmail)) {
    //             for (const record of leadRecords) {
    //                 const currentEmailEncrypted = record?.customer_email;
    //                 if (currentEmailEncrypted && (!Constants.renewalInvalidEmail.includes(currentEmailEncrypted))) {
    //                     encryptObj.email = currentEmailEncrypted;
    //                     decryptedEmail = record?.decrypted_pi?.customer_email ?? decryptedEmail;
    //                     break;
    //                 }
    //             }
    //         }

    //         const regex = /[*x#]{4}/;
    //         if (decryptedEmail && regex.test(decryptedEmail)) {
    //             for (const record of leadRecords) {
    //                 const decCustomerEmail = record?.decrypted_pi?.customer_email;
    //                 if (decCustomerEmail && (!Constants.renewalInvalidEmail.includes(decCustomerEmail)) && !regex.test(decCustomerEmail)) {
    //                     encryptObj.email = record?.customer_email;
    //                     break;
    //                 }
    //             }
    //         }

    //         let decryptResponse: any = {};
    //         if (encryptObj && (encryptObj.mobile || encryptObj.email)) {
    //             decryptResponse = await this.encryptionService.getDecrypt(encryptObj, String(lead.itms_ticket_id));
    //         }

    //         response.mobile_number = encryptObj?.mobile || lead?.mobile_number;
    //         response.mobile_number_decrypted = decryptResponse.mobile || lead?.mobile_number_decrypted;
    //         response.customer_email = encryptObj.email || lead?.customer_email;
    //         response.customer_email_decrypted = decryptResponse.email || lead?.customer_email_decrypted;
    //         await this.updateMobileInITMS(lead.itms_ticket_id, encryptObj);
    //         return Promise.resolve(response);
    //     } catch (error) {
    //         console.log("error in updating but did not to stop lead flow", error)
    //     }
    // }

    async fetchRecordsFromLMW(registration_number: string, lead_id: string) {
        try {
            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId: lead_id,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.FIND_LEAD_BY_REG_NO.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.FIND_LEAD_BY_REG_NO.URL +
                    "?registrationNumber=" +
                    registration_number,
                thirdPartyApiLogService: this.thirdPartyAPILogService,
            };

            const previousYearRecords = await this.thirdPartyUtility.get2(thirdPartyRequest);
            if (previousYearRecords && previousYearRecords.data) {
                return previousYearRecords.data;
            }
            return Promise.resolve([]);
        } catch (error) {
            this.logger.error("MotorLeadLMWService ~ fetchRecordsFromLMW ~ error:", error);
            return Promise.resolve([]);
        }
    }

    // async updateMobileInITMS(itms_ticket_id: number, body: object) {
    //     try {
    //         const thirdPartyRequest = {
    //             leadId: String(itms_ticket_id),
    //             apiName: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.SERVICE.UPDATE_MOBILE_EMAIL.API_NAME,
    //             url: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.BASE_URL + Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.SERVICE.UPDATE_MOBILE_EMAIL.URL + itms_ticket_id,
    //             body: {
    //                 "ticketForm": body
    //             },
    //             headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
    //             thirdPartyApiLogService: this.thirdPartyAPILogService,

    //         };

    //         const response = await this.thirdPartyUtility.put(thirdPartyRequest);
    //         return response;
    //     } catch (error) {
    //         const detail = JSON.stringify(error) === '{}' ? JSON.stringify(error.message) : JSON.stringify(error);
    //         if (error.code && error.message) {
    //             return Promise.reject(error);
    //         }
    //         return Promise.reject(ResponseFormatter.getFormattedError("MLLMWS007", MessageConstants.ERROR_UPDATE_DETAILS_IN_ITMS, detail));
    //     }
    // }

    async checkRenewalLeadExists(prevRequestId: string, lmwSavedLead: any) {
        try {
            const checkResponse = await this.motorLmwApiService.getAllLeadByParamData(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                { prevRequestId: prevRequestId },
                prevRequestId,
            );
            const existingLead = checkResponse?.[0];
            if (existingLead) {
                return Promise.resolve({
                    lmwLead: lmwSavedLead,
                    lmwResponse: {
                        data: {
                            lead_id: existingLead._id,
                        },
                    },
                });
            }
            return null;
        } catch (error) {
            this.logger.warn(
                `MotorLeadLMWService ~ checkRenewalLeadExists ~ error for prevRequestId ${prevRequestId}:`,
                error,
            );
            return null;
        }
    }
}
