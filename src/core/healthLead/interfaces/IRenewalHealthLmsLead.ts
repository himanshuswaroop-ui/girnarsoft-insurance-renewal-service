export interface IRenewalHealthLmsRequest {
    business: string;
    gender_primary: string;
    insured_member: string;
    spouse: string;
    spouse_gender: string;
    spouse_age: number;
    sum_insured: string;
    customer_name: string;
    mobile_number: string;
    customer_email: string;
    age: string | number;
    pincode: string;
    child_count: number;
    childs: any[];
    plan_type: string;
    insurer_name: string;
    insurer_id: number;
    plan_name: string;
    plan_id: number;
    premium: string;
    tenure: number;
    visit_id: string;
    renewal_expiry_date: string;
    grace_period_days: number;
    previous_policy_no: string;
    first_start_date: string;
    previous_total_amount: number;
    prev_request_id: string;
    dealer_id: number;
    is_rb_lead: number;
}

export interface IRenewalHealthLmsResponse {
    statusCode: number;
    data: {
        statusCode: number;
        data: {
            message: string;
            leadId: number;
        };
    };
    error?: {
        code: string;
        message: string;
        details?: any;
    };
}

export interface IRenewalHealthLmsLeadStepUpdateRequest {
    renewal_lms_lead_id: number;
    lead_step_name: string;
}

export interface IRenewalHealthLmsVoicebotRequest {
    itms_id: number;
}
