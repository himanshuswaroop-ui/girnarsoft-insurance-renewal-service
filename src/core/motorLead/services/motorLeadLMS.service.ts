import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { StringUtility } from "src/lib/stringUtility.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { MotorLeadDto } from "../dto/motorLead.dto";
import { ILMSValidation, IMotorLeadDoc } from "../interfaces/motorLead.interface";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { UlmsService } from "src/core/common/services/ulms.service";
import { IUlmsLeadRequest, IUlmsLeadResponse } from "src/core/common/interfaces/IUlms.interface";
import { MotorLeadUtility } from "src/lib/motorLeadUtility.lib";

@Injectable()
export class MotorLeadLMSService {
    constructor(
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLog: ThirdPartyApiLogService,
        private readonly encryptionService: EncryptionService,
        private readonly ulmsService: UlmsService,
    ) {}

    async processLeadForLMS(motorLead: MotorLeadDto) {
        try {
            const preparedData = await this.prepareLMSData(motorLead);

            const lmsValidations: ILMSValidation = await this.checkLMSValidations(preparedData);
            if (!lmsValidations.status) throw ResponseFormatter.getFormattedError("MLLMS006", lmsValidations.message);

            const pushToLMS = await this.sendToLMS(preparedData);
            return Promise.resolve(pushToLMS);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMS001", MessageConstants.FAILED_PUSH_LMS, detail),
            );
        }
    }

    private async prepareLMSData(motorLead: MotorLeadDto) {
        try {
            if (motorLead.customer_name && !motorLead.customer_first_name) {
                const customerName = StringUtility.getName(motorLead.customer_name);
                motorLead.customer_first_name = customerName.firstName;
                motorLead.customer_last_name = customerName.lastName;
            }
            const formattedAddons = motorLead?.pre_selectedAddons
                ?.map((addon) => {
                    return addon
                        .split("_")
                        .map((word: string, index: number) =>
                            index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1),
                        )
                        .join("");
                })
                .join(", ");
            const filtersArray = JSON.parse(motorLead.filters);
            const prevNcbvalue = MotorLeadUtility.getCorrectNcbPercent(motorLead);
            const resultObject: any = {
                request_id: motorLead.itms_ticket_id,
                lead_id: motorLead.lmw_mongo_id,
                mobile_number: motorLead.mobile_number_decrypted,
                mobile_number_decrypted: motorLead.mobile_number_decrypted,
                customer_name: motorLead.customer_name,
                customer_email: motorLead.customer_email_decrypted,
                customer_type: motorLead.customer_type,
                customer_email_decrypted: motorLead.customer_email_decrypted,
                registration_number: motorLead.registration_number,
                central_make_id: motorLead.central_make_id,
                central_model_id: motorLead.central_model_id,
                central_version_id: motorLead.central_version_id,
                central_make_name: motorLead.central_make_name,
                central_model_name: motorLead.central_model_name,
                central_version_name: motorLead.central_version_name,
                manufacturing_date: motorLead.manufacturing_date,
                manufacturing_year: motorLead.manufacturing_year,
                registration_date: motorLead.registration_date,
                registration_year: motorLead.registration_year,
                vehicle_category: motorLead.vehicle_category,
                fuel_type: motorLead.fuel_type,
                cc: motorLead.cc,
                make_model_name: motorLead.make_model_name,
                rto_code: motorLead.rto_code,
                rto_name: motorLead.rto_name,
                rto_city_id: motorLead.rto_city_id,
                rto_city_name: motorLead.rto_city_name,
                previous_insurer_id: motorLead.previous_insurer_id,
                previous_insurer_name: motorLead.previous_insurer_name,
                pyp_start_date: motorLead.pyp_start_date,
                pyp_end_date: motorLead.pyp_end_date,
                pyp_year_claim_taken: motorLead.pyp_year_claim_taken,
                prev_ncb_percent: prevNcbvalue,
                prev_idv: motorLead.prev_idv,
                prev_policy_type: motorLead.prev_policy_type,
                prev_premium: motorLead.prev_premium,
                policy_start_date: motorLead.policy_start_date,
                policy_end_date: motorLead.policy_end_date,
                lead_type: motorLead.lead_type,
                medium: motorLead.medium,
                is_renewal: "1",
                source: motorLead.source,
                sub_source: motorLead.sub_source,
                source_id: motorLead.source_id || 1,
                sub_source_id: motorLead.sub_source_id || 1,
                status: motorLead.lead_status,
                sub_status: motorLead.sub_status,
                stage: motorLead.lead_stage,
                policy_exp_before_90_days: motorLead.policy_exp_before_90_days,
                dealer_type: motorLead.dealer_type,
                broker_name: motorLead.broker_name,
                tp_policy_start_date: motorLead.tp_policy_start_date,
                tp_policy_end_date: motorLead.tp_policy_end_date,
                od_policy_start_date: motorLead.od_policy_start_date,
                od_policy_end_date: motorLead.od_policy_end_date,
                tp_policy_insurer_id: motorLead.tp_policy_insurer_id,
                tp_policy_number: motorLead.tp_policy_number,
                filters: motorLead.filters,
                pre_selectedAddons: formattedAddons,
                request_medium: motorLead.request_medium || motorLead.medium,
                seats: motorLead.seats,
                gvw: motorLead.gvw,
                policy_type: motorLead?.renewal_policy_type, //filtersArray?.policyType || motorLead.previous_policy_type,
                previous_policy_type: filtersArray?.policyType || motorLead.previous_policy_type,
                is_otp: -1,
                is_verified: false,
                customer_first_name: motorLead.customer_first_name,
                customer_last_name: motorLead.customer_last_name,
            };
            return Promise.resolve(resultObject);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMS002", MessageConstants.FAILED_PREPARE_DATA, detail),
            );
        }
    }

    private async checkLMSValidations(lmsPushData: MotorLeadDto) {
        try {
            let error = 0;
            let message = "";
            const requiredFields = Constants.LMS_FIELDS.requiredFields;

            requiredFields.forEach((fieldName) => {
                if (!ValidationUtility.validateField(lmsPushData, fieldName)) {
                    error = 1;
                    message += ` ${fieldName} is required`;
                }
            });

            return error ? { message, status: false } : { status: true };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMS004", MessageConstants.FAILED_VALIDATION, detail),
            );
        }
    }

    private async sendToLMS(lmsData: MotorLeadDto) {
        try {
            const requestParams: ThirdPartyPostDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.CREATE_LEAD.URL,
                body: lmsData,
                leadId: String(lmsData.request_id),
                headers: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.HEADERS,
                thirdPartyApiLogService: this.thirdPartyApiLog,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.CREATE_LEAD.API_NAME,
            };

            const apiResponse = await this.thirdPartyUtility.post2(requestParams);

            return apiResponse;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMS005", MessageConstants.LMS_API_FAILED, detail),
            );
        }
    }
}
