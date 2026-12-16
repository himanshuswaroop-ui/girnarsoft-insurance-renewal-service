export interface IVoiceBotHealthPremiumData {
    itms_ticket_id?: number;
    premium_amount?: number;
    doc_id?: string;
    uploaded_by?: string;
}

export interface IVoiceBotMotorPremiumData {
    itms_ticket_id?: number;
    premium_amount?: number;
    doc_id?: string;
    uploaded_by?: string;
}

export interface IVoiceBotCohortData {
    product?: string;
    request_id?: number;
    doc_id?: string;
    uploaded_by?: string;
    status?: number;
    retry_count?: number;
    message?: string;
}
