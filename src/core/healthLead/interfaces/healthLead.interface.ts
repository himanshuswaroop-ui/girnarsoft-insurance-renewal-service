import { Request } from "express";

export interface IHealthLead {
    find(req: Request): Promise<any>;
}

export interface ICreationData {
    isDialer: boolean;
    source: string;
    sub_source: string;
    medium: string;
    health_first_name: string;
    age?: string;
    gender: string;
    agent_id: number;
    dealer_id: number | null;
    dealer_name: string | null;
    dealer_city: string | null;
    parent_id: number;
    ip_address: string;
    city_name: string;
    state_id: number;
}

export interface IMemberDetails {
    [key: string]: {
        title: string;
        first_name: string;
        last_name: string;
        gender: string;
        age: number;
        dob: string;
        type: string;
        qualification: string;
        qualification_code: string;
        blood_group: string | null;
        marital_status: string | null;
        weight: number;
        height_feet: number;
        height_inch: number;
        height_cm: string;
        bmi: string | number;
        annual_income: string;
        relationship: string;
        occupation: string;
        occupation_id: number | null;
        politically_exposed: number;
        passport_no: string | null;
    };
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

export interface ISelectedQuotes {
    case_id: string;
    insurer_logo: string;
    premium_id: string;
    sum_insured: number;
    policy_premium: string;
    deductible: string;
    term_condition: string;
    combo_si_details: any[];
    top_up_premium: any[];
    base_plan_premium: any[];
}

export interface INomineeDetails {
    name: string;
    mobile: string;
    mobile_masked?: string;
    age: string | number;
    dob: string;
    address: string;
    relationship_text: string;
    relationship: string;
}

export interface IProposerDetails {
    proposer_type: number;
    title: string;
    first_name: string;
    last_name: string;
    full_name: string;
    gender: string;
    mobile: number;
    mobile_masked?: string;
    email: string;
    email_masked?: string;
    dob: string;
    age: string | number;
    occupation: string;
    occupation_id: string;
    pan_number: string;
    pan_number_masked?: string;
    annual_income: string;
    aadhaar_number: string;
    aadhaar_number_masked?: string;
    marital_status: string;
    qualification: string;
    qualification_code: string;
    gst_number: string;
    relationship: string;
    relationship_id: string;
    weight: string;
    height_feet: string;
    height_inch: string;
    politically_exposed: number;
    tnc_paperless: number;
    eia_type: number;
    eia_number: string;
    eia_value: number;
}

export interface IPayment {
    payment_link: string;
    payment_expiry: string;
    ref_id: string;
    payment_offline_link: string;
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

export interface IOrderDetails {
    insured_id: string;
    insurer_name: string;
    insurer_slug: string;
    plan: string;
    plan_slug: string;
    plan_id: string;
    type: string;
    is_canceled: boolean;
    transaction_no: string;
    payment_status: boolean;
    total_amount: number;
    quote_amount: string;
    order_amount: string;
    tax: string;
    policy_issued: boolean;
    policy_term: number;
    sum_insured: number;
    sum_insured_title: string;
    deductible: string;
    proposer_number: string;
    payment_stage: string;
    base_product_id: string;
    payment_params: IPaymentParams;
    uw_decision: string;
    uw_decision_message: string;
    medical_status: boolean;
    policy_number: string;
    transaction_time_stamp: string;
    message?: string;
}

export interface IPaymentParams {
    extra_param1: string;
    extra_param2: string;
}

export interface IOrder {
    total_amount: number;
    quote_amount: string;
    payment_status: boolean;
    payment_mode: string;
    is_port: boolean;
    order_amount: string;
    tax: string;
    tax_type: string;
    order_details: {
        [key: string | number]: IOrderDetails;
    };
}

export interface IGracePeriodDetails {
    days: number;
    start_date: string;
    end_date: string;
    is_integrate: boolean;
    before_expiry_period_day: string;
}

export interface IHealthLeadDoc {
    _id?: string;
    is_process?: boolean;
    renewal_doc_url_present?: boolean;
    visit_id: string;
    account_uuid: string;
    itms_ticket_id: number;
    lmw_mongo_id?: string;
    lms_lead_id?: number;
    renewal_lms_id?: number;
    renewal_lms_response?: any;
    health_sum_insured?: number;
    city_name?: string;
    city_id?: string;
    pincode?: string;
    creationData: ICreationData;
    member_details: IMemberDetails;
    visit_details: IVisitDetails; // Define this type as per requirement
    selected_quotes: ISelectedQuotes;
    questions: string;
    question_answer: string;
    nominee_details: INomineeDetails;
    proposer_details: IProposerDetails;
    payment: IPayment;
    policy_details: IPolicyDetails;
    communication_details: ICommunicationDetails;
    order: IOrder;
    retry?: number;
    stage?: number;
    stageError?: string;
    masterData?: IMasterData;
    previous_policy_details?: any;
    lmw_response?: any;
    lms_response?: IHealthLMSResponse;
    status?: string;
    renewal_doc_url?: string;
    isRepush?: boolean;
    grace_period_details?: IGracePeriodDetails;
    existing_disease?: any;
    errorMsg?: string;
    error_code?: string;
    bitly_status?: any;
    bitly_url?: string;
    isB2CLead?: boolean;
    isDealerMobileSameAsProposer?: boolean;
    isDealerEmailSameAsProposer?: boolean;
    business_source?: string;
    rn_parsed_premium?: any;
    isRbRequest?: number;
}
export interface IMasterData {
    [key: string]: any;
}
export interface IHealthCRMDoc {
    product: string;
    business: string;
    whatsAppOptIn: boolean;
    gender_primary: string;
    utm_source: string;
    insured_member: string;
    spouse: string;
    self_relation: string;
    spouse_gender: string;
    spouse_age: number;
    assured_sum: number;
    customer_name: string;
    mobile_number: string;
    customer_email: string;
    prefill: false;
    age: string | number;
    city_name: string;
    city_id: string;
    pincode: string;
    child_count: number;
    childs: any;
    digest: string;
    existing_disease: any;
    agid: string;
    utm_medium: string;
    utm_campaign: string;
    aoi: string;
    ap: string;
    ci: string;
    cre: string;
    fid: string;
    lop: string;
    ma: string;
    mo: string;
    network: string;
    pl: string;
    ti: string;
    utm_device: string;
    utm_term: string;
    track: string;
    referrer: string;
    plan_type: string;
    source: string;
    sub_source: string;
    medium: string;
    step: number;
    is_verified: boolean;
    otpVerifiedSource: string;
    pageTemplateName: string;
    connectoid: string;
    browseeid: string;
    buying_period: string;
    allowedcheck: boolean;
    renewLead: boolean;
    insurer_name: string;
    insurer_id: string;
    plan_name: string;
    plan_id: string;
    cover: number;
    premium: number;
    tenure: number;
    visit_id: any;
    renewal_expiry_date: string;
    grace_period_days: number;
    previous_policy_no: string;
    first_start_date: string;
    previous_total_amount: number;
}

export interface IHealthLMSResponse {
    lead_id: number;
    status: string;
}
export interface IHealthLMWResponse {
    lmw_mongo_id: string;
    selected_quotes: ISelectedQuotes;
    previous_policy_details: any;
}

export interface IHealthRenewalLead {
    is_data_send_itms: number;
    visit_id: string;
    ip_address: string;
    source: string;
    sub_source: string;
    medium: string;
    first_name: string;
    last_name: string;
    gender: string;
    email: string;
    mobile: string;
    email_masked: string;
    mobile_masked: string;
    health_sum_insured: number;
    sum_insured_title: string;
    age: number;
    city_id: number;
    city_name: string;
    state_id: number;
    state_name: string;
    agent_id: number;
    parent_id: number;
    dealer_id: number;
    dealer_name: string;
    dealer_city: number;
    pincode: number;
    lead_hash: string;
    previous_insurer_slug: string;
    step_name: string;
    step_id: number;
    policy_type: string;
    policy_mode: string;
    qr_code: string;
    isLatestRenewal: boolean;
    previous_itms_insurer_slug: string;
    groups: { 1: IGroups };
    order: IOrder;
    account_uuid: string;
    renewal_doc_url: string;
    existing_disease: any;
}

export interface IGroups {
    is_proposer_submitted: boolean;
    is_proposer_submitted_count: number;
    itms_ticket_id: number;
    itms_ticket_view_id: string;
    status_id: number;
    sub_status_id: number;
    lms_lead_id: number;
    lms_status_id: number;
    lms_sub_status_id: number;
    isProposalCommon: boolean;
    isPolicyCommon: boolean;
    isDocCommon: boolean;
    member_details: IMemberDetails;
    visit_details: IVisitDetails;
    selected_quotes: string;
    questions: any[];
    question_answer: any[];
    nominee_details: INomineeDetails;
    proposer_details: IProposerDetails;
    payment: IPayment;
    grace_period_details: IGracePeriodDetails;
    previous_policy_details: IPreviousPolicyDetails;
    policy_details: IPolicyDetails;
    communication_details: ICommunicationDetails;
    step_logs: { [key: string]: boolean };
    api_response_logs: IAPIResponseLogs;
    is_payment_link: boolean;
    itms_agent_id: number;
    itms_url: string;
    sub_status_name: string;
    status_name: string;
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

export interface IDateRange {
    start_date: string;
    end_date: string;
}

export interface IHealthLeadStats {
    startDate?: string;
    endDate?: string;
}
