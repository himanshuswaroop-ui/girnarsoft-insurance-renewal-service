export interface InputDto<query, file, param, headers> {
    query?: query;
    file?: file;
    param?: param;
    headers?: headers;
}

export interface ICommunicationHealthDetails {
    _id: string;
    itms_ticket_id: number;
    customer_name: string;
    lmw_mongo_id: string;
    policy_end_date: string;
    policy_number: string;
    customer_email_decrypted: string;
    mobile_number: string;
    prev_insurer_name: string;
    remaining_days: number;
}

export interface ICommunicationSmeDetails {
    _id: string;
    itms_ticket_id: number;
    customer_name: string;
    policy_end_date: string;
    policy_number: string;
    customer_email_decrypted: string;
    mobile_number: string;
    prev_insurer_name: string;
    remaining_days: number;
    lob: string;
    intimation_link: string;
    lmw_mongo_id?: string;
    firstNotificationDate?: string;
}

export interface ICommunicationQueueObj {
    product_type: string;
    communication_medium: number; // 1 => sms, 2 => Whatsapp, 3 => Email
    remaining_days?: number;
    itms_ticket_id: number;
    data: any;
    business_source: string;
    trackingId: string;
}

export interface ICommunicationLeadData {
    _id?: string; // Format: productType_itmsTicketId_remainingDays
    status?: number;
    response?: any;
    data?: ICommunicationQueueObj;
    retry?: number;
    itms_ticket_id?: number;
    product_type?: string;
    remaining_days?: number;
    business_source?: string;
    trackingId?: string;
}

export interface IWhatsappB2BCommunicationData {
    _id?: string;
    itms_ticket_id: number;
    product_type?: string;
    whatsapp_template_name: string;
    advisor_email: string;
    user_type: string;
    mobile: string;
    doc_id?: string;
    uploaded_by?: string;
    customer_name?: string;
    status?: number;
    is_active?: number;
    frequency_sent?: number;
    visit_id?: string;
    retry?: number;
    last_sent_date?: string;
    previously_sent_responses?: string[];
    advisor_assigned_response?: boolean;
    policy_end_date?: string;
    communication_sent_type?: string[];
    failed_reason?: string;
    registration_number?: string;
    policy_number?: string;
    renewal_link?: string;
}

export interface IWhatsappB2BCommHelperData {
    itms_ticket_id?: number;
    visit_id?: string;
    customer_name?: string;
    mobile_number?: string;
    policy_end_date?: string;
    registration_number?: string;
    policy_number?: string;
}

export interface IRenewalChatbotAdvisorConnectData {
    TEMPLATE_NAME?: string;
    COMMUNICATION_EMAIL_REFERENCE_ID?: string;
    COMMUNICATION_EMAIL_CUSTOMER_UUID?: string;
    COMMUNICATION_EMAIL_REFERENCE_TYPE?: string;
    COMMUNICATION_CHATBOT_EMAIL_SENT_TO?: any;
    download_renewal_notice?: string;
    renewal_quotes?: string;
    renewal_payment?: string;
}

export interface IB2BCustomerCommunicationQuery {
    remaining_days: number;
    motor_lead_id?: string;
    limit?: number;
}

export interface ICommunicationQueueMessage {
    _id?: string;
    outbox_id: string;
    channel: string;
    itms_ticket_id: number;
    lmw_mongo_id?: string;
    remaining_days: number;
    notification_type: string; // Required field from queue message
    registration_number: string;
    prev_policy_number: string;
    prev_policy_type: string;
    vehicle_category: string;
    previous_insurer_name: string;
    data: {
        template_name: string;
        template_variable?: string;
        subject_variable?: string; // For email channel only
        to: string;
        reference_type?: string;
        reference_id?: string;
    };
    product_type?: string;
    business_source?: string;
    trackingId?: string;
}
