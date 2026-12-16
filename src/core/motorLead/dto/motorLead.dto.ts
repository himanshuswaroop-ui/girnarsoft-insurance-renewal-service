import { IsBoolean, IsDate, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";
import { MOTOR_LEAD_RECON } from "../constants/motorLeadRecon.constants";

export class MotorLeadDto {
    _id?: string;

    @IsNotEmpty({ message: "itms_ticket_id is required", context: { code: "MV008" } })
    @IsInt({ message: "ITMS ticket id must be an integer", context: { code: "MV0009" } })
    itms_ticket_id: number;

    @IsString({ message: "LMW mongo id must be a string", context: { code: "MV0010" } })
    lmw_mongo_id?: string;

    @IsInt({ message: "LMS lead id must be a number", context: { code: "MV0011" } })
    lms_lead_id?: number;

    @IsInt({ message: "retry must be integer", context: { code: "MV0012" } })
    retry?: number;

    @IsInt({ message: "stage must be integer", context: { code: "MV0012" } })
    stage?: number;

    @IsInt({ message: "stageError must be string", context: { code: "MV0012" } })
    stageError?: string;

    @IsBoolean({ message: "isRepush must be boolean", context: { code: "MV0012" } })
    isRepush?: boolean;
    @IsString({ message: "renewal doc must be string", context: { code: "MV0015" } })
    renewal_doc_url?: string;

    lmw_response?: any;
    lms_response?: any;

    @IsNotEmpty({ message: "mobile must be present", context: { code: "MV0012" } })
    @IsInt({ message: "mobile must be an number or string", context: { code: "MV0013" } })
    @IsString({ message: "mobile must be an number or string", context: { code: "MV0013" } })
    mobile_number: string;

    @IsNotEmpty({ message: "decrypted mobile must be present", context: { code: "MV0014" } })
    @IsString({ message: "mobile must be an number or string", context: { code: "MV0015" } })
    mobile_number_decrypted?: string | number;

    @IsNotEmpty({ message: "customer_name must be present", context: { code: "MV0016" } })
    @IsString({ message: "customer_name must be string", context: { code: "MV0017" } })
    customer_name: string;

    @IsNotEmpty({ message: "email must be present", context: { code: "MV0018" } })
    @IsString({ message: "email must be string", context: { code: "MV0019" } })
    customer_email: string;

    @IsNotEmpty({ message: "decrypted email must be present", context: { code: "MV0020" } })
    @IsString({ message: "email must be string", context: { code: "MV0021" } })
    customer_email_decrypted?: string;

    @IsNotEmpty({ message: "registration_number must be present", context: { code: "MV0021" } })
    @IsString({ message: "registration_number must be string", context: { code: "MV0022" } })
    registration_number: string;

    registration_date?: string;

    registration_year?: string;

    @IsNotEmpty({ message: "central_make_id must be present", context: { code: "MV0023" } })
    @IsString({ message: "central_make_id must be string", context: { code: "MV0024" } })
    central_make_id: string;

    @IsNotEmpty({ message: "central_model_id must be present", context: { code: "MV0025" } })
    @IsString({ message: "central_model_id must be string", context: { code: "MV0026" } })
    central_model_id: string;

    @IsNotEmpty({ message: "central_version_id must be present", context: { code: "MV0026" } })
    @IsString({ message: "central_version_id must be string", context: { code: "MV0027" } })
    central_version_id?: string;

    @IsNotEmpty({ message: "central_make_name must be present", context: { code: "MV0028" } })
    @IsString({ message: "central_make_name must be string", context: { code: "MV0029" } })
    central_make_name: string;

    @IsNotEmpty({ message: "central_model_name must be present", context: { code: "MV0030" } })
    @IsString({ message: "central_model_name must be string", context: { code: "MV0031" } })
    central_model_name: string;

    @IsNotEmpty({ message: "Central version name must be present", context: { code: "MV0012" } })
    @IsString({ message: "Central version name must be a string", context: { code: "MV0013" } })
    central_version_name: string;

    // @IsDate({ message: 'Manufacturing date must be a date or string', context: { code: 'MV0015' } })
    @IsString({ message: "Manufacturing date must be a date or string", context: { code: "MV0015" } })
    manufacturing_date: string | Date;

    @IsNotEmpty({ message: "Manufacturing year must be present", context: { code: "MV0016" } })
    @IsString({ message: "Manufacturing year must be a string", context: { code: "MV0017" } })
    manufacturing_year: string;

    @IsNotEmpty({ message: "Vehicle category must be present", context: { code: "MV0018" } })
    @IsString({ message: "Vehicle category must be a string", context: { code: "MV0019" } })
    vehicle_category: string;

    vehicle_sub_category?: string;
    vehicle_sub_type?: string;
    request_id?: number;

    @IsNotEmpty({ message: "Fuel type must be present", context: { code: "MV0020" } })
    @IsString({ message: "Fuel type must be a string", context: { code: "MV0021" } })
    fuel_type: string;

    @IsNotEmpty({ message: "CC must be present", context: { code: "MV0022" } })
    @IsString({ message: "CC must be a string or number", context: { code: "MV0023" } })
    cc: string | number;

    @IsNotEmpty({ message: "Make model name must be present", context: { code: "MV0024" } })
    @IsString({ message: "Make model name must be a string", context: { code: "MV0025" } })
    make_model_name: string;

    @IsNotEmpty({ message: "RTO code must be present", context: { code: "MV0026" } })
    @IsString({ message: "RTO code must be a string", context: { code: "MV0027" } })
    rto_code: string;

    @IsNotEmpty({ message: "RTO name must be present", context: { code: "MV0028" } })
    @IsString({ message: "RTO name must be a string", context: { code: "MV0029" } })
    rto_name: string;

    @IsNotEmpty({ message: "Previous insurer ID must be present", context: { code: "MV0032" } })
    @IsInt({ message: "Previous insurer ID must be a number or string", context: { code: "MV0033" } })
    @IsString()
    previous_insurer_id: string | number;

    @IsNotEmpty({ message: "RTO city ID must be present", context: { code: "MV0030" } })
    @IsString({ message: "RTO city ID must be a string", context: { code: "MV0031" } })
    rto_city_id: string;

    @IsNotEmpty({ message: "RTO city name must be present", context: { code: "MV0032" } })
    @IsString({ message: "RTO city name must be a string", context: { code: "MV0033" } })
    rto_city_name: string;

    @IsNotEmpty({ message: "Previous insurer name must be present", context: { code: "MV0034" } })
    @IsString({ message: "Previous insurer name must be a string", context: { code: "MV0035" } })
    previous_insurer_name: string;

    @IsNotEmpty({ message: "PYP start date must be present", context: { code: "MV0036" } })
    // @IsDate({ message: 'PYP start date must be a date or string', context: { code: 'MV0037' } })
    @IsString({ message: "PYP start date must be a date or string", context: { code: "MV0037" } })
    pyp_start_date: string | Date;

    @IsNotEmpty({ message: "PYP end date must be present", context: { code: "MV0038" } })
    pyp_end_date: string;

    @IsNotEmpty({ message: "PYP year claim taken must be present", context: { code: "MV0040" } })
    @IsString({ message: "PYP year claim taken must be a string", context: { code: "MV0041" } })
    pyp_year_claim_taken: string;

    @IsNotEmpty({ message: "Previous NCB percent must be present", context: { code: "MV0042" } })
    @IsString({ message: "Previous NCB percent must be a string or number", context: { code: "MV0043" } })
    prev_ncb_percent: number | string;

    @IsString({ message: "Previous IDV must be a string or number", context: { code: "MV0045" } })
    prev_idv?: string | number;

    @IsString({ message: "Previous policy type must be a string", context: { code: "MV0047" } })
    prev_policy_type?: string;

    @IsString({ message: "Previous premium must be a string or number", context: { code: "MV0049" } })
    prev_premium?: string | number;

    @IsNotEmpty({ message: "Policy start date must be present", context: { code: "MV0050" } })
    @IsDate({ message: "Policy start date must be a date or string", context: { code: "MV0051" } })
    @IsString({ message: "Policy start date must be a date or string", context: { code: "MV0051" } })
    policy_start_date: Date | string;

    @IsNotEmpty({ message: "Policy end date must be present", context: { code: "MV0052" } })
    @IsDate({ message: "Policy end date must be a date or string", context: { code: "MV0053" } })
    @IsString({ message: "Policy end date must be a date or string", context: { code: "MV0053" } })
    policy_end_date: Date | string;

    @IsString({ message: "Lead type must be a string", context: { code: "MV0054" } })
    lead_type: string;

    @IsString({ message: "Source must be a string", context: { code: "MV0001" } })
    @IsNotEmpty({ message: "Source is required", context: { code: "MV0002" } })
    source: string;

    @IsString({ message: "Medium must be a string", context: { code: "MV0004" } })
    @IsNotEmpty({ message: "Medium is required", context: { code: "MV0005" } })
    medium: string;

    @IsNotEmpty({ message: "is_renewal is required", context: { code: "MV006" } })
    @IsBoolean({ message: "is_renewal must be a boolean or integer (0/1) ", context: { code: "MV007" } })
    @IsNumber({}, { message: "is_renewal must be a boolean or integer (0/1)", context: { code: "MV007" } })
    is_renewal: boolean | number;

    @IsNotEmpty({ message: "Sub source must be present", context: { code: "MV0055" } })
    @IsString({ message: "Sub source must be a string", context: { code: "MV0056" } })
    sub_source: string;

    @IsNotEmpty({ message: "Source ID must be present", context: { code: "MV0057" } })
    @IsInt({ message: "Source ID must be a number", context: { code: "MV0058" } })
    source_id: number;

    @IsNotEmpty({ message: "Sub source ID must be present", context: { code: "MV0059" } })
    @IsInt({ message: "Sub source ID must be a number", context: { code: "MV0060" } })
    sub_source_id: number;

    @IsInt({ message: "Policy expiry before 90 days must be a number", context: { code: "MV0061" } })
    policy_exp_before_90_days: number;

    @IsNotEmpty({ message: "Dealer type must be present", context: { code: "MV0062" } })
    @IsInt({ message: "Dealer type must be a number", context: { code: "MV0063" } })
    dealer_type: number;

    @IsString({ message: "Broker name must be a string", context: { code: "MV0064" } })
    broker_name: string;

    @IsString({ message: "TP policy start date must be a date or string", context: { code: "MV0092" } })
    @IsDate({ message: "TP policy start date must be a date or string", context: { code: "MV0092" } })
    tp_policy_start_date: Date | string;

    @IsString({ message: "TP policy end date must be a date or string", context: { code: "MV0092" } })
    @IsDate({ message: "TP policy end date must be a date or string", context: { code: "MV0093" } })
    tp_policy_end_date: Date | string;

    @IsString({ message: "OP policy start date must be a date or string", context: { code: "MV0092" } })
    @IsDate({ message: "OD policy start date must be a date or string", context: { code: "MV0094" } })
    od_policy_start_date: Date | string;

    @IsString({ message: "OD policy end date must be a date or string", context: { code: "MV0092" } })
    @IsDate({ message: "OD policy end date must be a date or string", context: { code: "MV0095" } })
    od_policy_end_date: Date | string;

    @IsString({ message: "TP policy insurer ID must be a string or number", context: { code: "MV0096" } })
    @IsInt({ message: "TP policy insurer ID must be a string or number", context: { code: "MV0096" } })
    tp_policy_insurer_id: number | string;

    filters: any;

    pre_selectedAddons?: any;

    customer_type?: string;
    seats?: string;
    gvw?: string;
    remarks?: string;
    is_payment_before_proposal_journey?: number;
    kyc_status?: string;
    pageTemplateName?: string;
    code?: string;
    pyp_policy_expired?: any;
    previous_claim?: string;
    policy_expired?: string;
    selected_quote?: any;
    lead_stage?: string;
    lead_status?: string;
    sub_status?: string;
    platform?: string;
    request_medium?: string;
    userid?: string | number;
    dealer_id: string | number;
    gcdcode?: string;
    refer_dealer_id?: string;
    customer_alt_mobile?: string;
    prev_policy_no?: string;
    whatsappOptIn?: string;
    dealer_city_id?: string | number;
    tp_policy_number?: string;
    creatorType?: string;
    tenant_id?: string | number;
    eligibleForLMS?: boolean | number;
    customer_first_name?: string;
    customer_last_name?: string;
    lead_id?: string;
    proposal_detail?: any;
    utm_source?: string;
    utm_campaign?: string;
    utm_campaign_query_string?: string;
    utm_medium?: string;
    bitly_url?: string;
    is_otp?: number;
    is_verified?: boolean;
    previous_policy_type?: string;
    policy_type?: string;
    policy_doc_link?: string;
    masked_policy_doc_link?: string;
    user_uuid?: string;
    customer_gender?: string;
    variant_id?: string;
    renewal_policy_type?: string;
    parsed_prev_ncb_percent?: number;
    isRbRequest?: number;
}

export class MotorLeadRepushDto {
    @IsNumber({})
    @IsOptional()
    itms_ticket_id: number;

    @IsString()
    @IsOptional()
    id: string;
}

export class MotorLeadCountDto {
    @IsOptional()
    @IsString()
    @Type(() => String)
    month: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    year: number;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    insurer_id: number;
}

export class MotorLeadGetMaskedPypDocDto {
    @IsOptional()
    @IsString()
    lmwMongoId: string;
}

export class MotorLeadReconDto {
    @IsNotEmpty({ message: "type is required" })
    @IsIn(Object.values(MOTOR_LEAD_RECON.TYPES), { message: "type must be TP or OD" })
    type: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    limit?: number;
}
