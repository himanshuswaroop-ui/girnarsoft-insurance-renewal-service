export interface InputDto<query, file> {
    query?: query;
    file?: file;
}

export interface IBitlyData {
    _id?: string;
    itms_ticket_id?: number;
    policy_number?: string;
    lmw_mongo_id?: string;
    bitly_url: string;
    lob: string;
    doc_id?: string;
    itms_response_get_details?: any;
    itms_response_add_bitly?: any;
    lmw_response_add_bitly?: any;
    status?: number;
    failed_reason?: number;
    retry?: number;
}

export interface IExcelInputData {
    policyNumber?: number;
    itmsTicketId?: number;
    lob: string;
    bitlyLink: string;
}

export interface IBitlyItmsResponse {
    itms_response_get_details: string;
    itms_ticket_id?: number | string;
    policy_number?: string;
}

export interface BitlyCountReportResponse {
    itms_total_leads?: number;
    total_rs_leads?: number;
    total_leads_with_bitly?: number;
    total_leads_without_bitly?: number;
    total_leads_without_bitly_upload?: number;
    total_leads_without_bitly_autogenrated?: number;
    bitly_upload_with_failure?: number;
    bitly_upload_with_progress?: number;
}
