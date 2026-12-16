import { Request } from "express";
import { IUlmsLeadResponse } from "../../common/interfaces/IUlms.interface";

export interface IMotorLead {
    find(req: Request): Promise<any>;
}

export interface IMotorFailedLeadDoc {
    itms_ticket_id: number;
    stage: number;
    retry: number;
    error: any;
    // errorMsg: string;
    status: number;
}

export interface IVisitDetails {
    insured_type: string;
    sum_insured: number;
    max_gender: string;
    max_age: number;
    dob: string;
    insured_member: string;
    members: string;
    max_age_child: number;
    plan_type: string;
}

export interface IPolicyDetails {
    proposer_number: string;
    policy_number: string;
    policy_term: number;
    policy_issue_date: string | null;
    policy_start_date: string;
    policy_end_date: string;
    file_name: string;
    policy_booking_date: string;
    previous_policy_no?: string;
    first_start_date?: string;
    total_amount?: number;
}

export interface ICommunicationDetails {
    address_1: string;
    address_2: string;
    pincode: string;
    area: string;
    area_code: string;
    city_id: string;
    city: string;
    state: string;
}

export interface IGracePeriodDetails {
    days: number;
    start_date: string;
    end_date: string;
    is_integrate: boolean;
    before_expiry_period_day: string;
}

export interface IMotorLeadDoc {
    _id?: string;
    lead_id?: string;
    userid?: string;
    itms_ticket_id: number;
    lmw_mongo_id?: string;
    lms_lead_id?: number;
    retry?: number;
    stage?: number;
    stageError?: string;
    isRepush?: boolean;
    customer_first_name?: string;
    customer_last_name?: string;
    renewal_doc_url?: string;
    lmw_response?: any;
    lms_response?: IMotorLMSResponse;
    masterData?: any;
    mobile_number: string;
    mobile_number_decrypted?: string | number;
    customer_name: string;
    customer_email: string;
    customer_email_decrypted?: string;
    registration_number: string;
    central_make_id: string;
    central_model_id: string;
    central_version_id?: string;
    central_make_name: string;
    central_model_name: string;
    central_version_name: string;
    case_type: string;
    manufacturing_date: Date | string;
    registration_date: string;
    manufacturing_year: string;
    vehicle_category: string;
    vehicle_sub_category?: string;
    vehicle_sub_type?: string;
    fuel_type: string;
    cc: string | number;
    make_model_name: string;
    rto_code: string;
    rto_name: string;
    rto_city_id: string;
    rto_city_name: string;
    previous_insurer_id: number | string;
    previous_insurer_name: string;
    pyp_start_date: string;
    pyp_end_date: string;
    pyp_year_claim_taken: string;
    prev_ncb_percent: number | string;
    prev_idv?: string | number;
    prev_policy_type?: string;
    prev_premium?: string | number;
    policy_start_date: Date | string;
    policy_end_date: Date | string;
    lead_type: string;
    medium: string;
    is_renewal: boolean | number;
    source: string;
    sub_source: string;
    source_id: number;
    sub_source_id: number;
    seats?: string;
    policy_exp_before_90_days: number;
    dealer_id: string;
    gcdcode?: string;
    renewal_notice_file_name: string;
    tenant_id: string | number;
    dealer_type: number;
    broker_name: string;
    tp_policy_start_date: string;
    tp_policy_end_date: string;
    od_policy_start_date: string;
    od_policy_end_date: string;
    tp_policy_insurer_id: number | string;
    filters: string;
    gvw?: string;
    pre_selectedAddons?: any;
    bitly_url?: string;
    eligibleForLMS?: boolean;
    proposal_detail?: any;
    status?: string;
    pos_token?: string;
    pos_response?: any;
    ulms_lead_id?: number;
    policy_doc_link?: string;
    masked_policy_doc_link?: string;
    user_uuid?: string;
    customer_gender?: string;
    policy_medium?: string;
    prev_policy_number: string;
    variant_id?: string;
    renewal_policy_type?: string;
    errorMsg?: string;
    error_code?: string;
    insurerOfflineLink?: string;
    bitly_status?: any;
    parsed_prev_ncb_percent?: number;
    addons?: string[];
    pyp_parsing_status?: string;
    pyp_parsing_retry_count?: number;
    pyp_parsing_last_error?: any;
    pyp_parsing_queued_at?: Date;
    pyp_parsing_processing_at?: Date;
    pyp_parsing_success_at?: Date;
    pyp_parsing_failed_at?: Date;
    push_lead_to_voicebot?: boolean;
    isDealerMobileSameAsProposer?: boolean;
    isDealerEmailSameAsProposer?: boolean;
    isRbRequest?: number;
}

export interface IMasterData {
    [key: string]: any;
}

export interface IMotorLMSResponse {
    lead_id: number;
    status: string;
}

export interface IAPIResponseLogs {
    proposal_submit_api_response: string;
    save_payment_gateway_data_api_response: string;
    itms_api_response_log: string;
    policy_doc_api_response: string;
    itms_update_policy_api: string;
    policy_doc_manual_api_response: string;
    policy_doc_update_api_response: string;
    connecto_api_response: string;
    after_payment_status_update_by_itms_api_response: string;
    after_payment_lms_add_api_response: string;
    after_payment_status_update_by_lms_api_response: string;
    after_payment_lms_update_api_response: string;
    after_payment_status_update_to_itms_api_response: string;
    itms_update_api_response_log: string;
}

export interface IPreviousPolicyDetails {
    policy_number: string;
    proposer_number: string;
    policy_term: number;
    policy_issue_date: string;
    policy_start_date: string;
    policy_end_date: string;
    file_name: string;
    policy_booking_date: string;
    insurer_logo: string;
    first_start_date: string;
    total_amount: string;
    quote_amount: string;
    order_amount: string;
    tax: string;
}

export interface ILMWResponse {
    [key: string]: any;
}

export interface ILMSValidation {
    message?: string;
    status: boolean;
}

export interface IMotorDeadLetterLeadDoc {
    itms_ticket_id: number;
    data: any;
    status: number;
}

export interface IMotorMaskedPolicyDoc {
    policy_doc_link: string;
    itms_ticket_id: number;
}
export interface IAdvancedBotCohortEvent {
    motor_lead_id: string;
    itms_ticket_id: number;
}
