export interface IUlmsLeadRequest {
    product: string;
    business: string;
    request_id: number;
    visit_id: string;
    mobile_number: string | number;
    customer_name: string;
    customer_email: string;
    customer_type: string;
    registration_number: string;
    central_make_id: string | number;
    central_model_id: string | number;
    central_version_id: string;
    manufacturing_date: string | Date;
    registration_date: string | Date;
    vehicle_category: string;
    fuel_type: string;
    cc: string | number;
    rto_code: string;
    rto_city_id: string | number;
    rto_city_name: string;
    previous_insurer_id: string | number;
    policy_start_date: string | Date;
    policy_end_date: string | Date;
    seats: string | number;
    tp_policy_start_date: string | Date;
    tp_policy_end_date: string | Date;
    od_policy_start_date: string | Date;
    od_policy_end_date: string | Date;
    policy_type: string;
    previous_policy_type: string;
    prev_idv: string | number;
    pyp_start_date: string | Date;
    pyp_end_date: string | Date;
    previous_insurer_name: string;
    prev_premium: string | number;
    business_type: string;
    central_make_name: string;
    central_model_name: string;
    central_version_name: string;
    source: string;
    sub_source: string;
    medium: string;
    dealer_id: string | number;
    is_rb_request: number;
    renewLead: boolean;
}

export interface IUlmsLeadResponse {
    status: number;
    message: string;
    payload?: {
        message: string;
        lmsLeadId: number;
        otpVerifiedBefore: number;
    };
    error?: {
        code: string;
        message: string;
        details?: any;
    };
}

export interface IUlmsVoicebotRequest {
    itms_id: number;
}
