export interface InputDto<params, file> {
    params?: params;
    files?: file[];
}

export interface IAdditionalRnData {
    _id?: string;
    itms_ticket_id?: string;
    policy_number?: string;
    sheet_policy_number?: string;
    insurer_name?: string;
    insurer_id: number;
    broker_name?: string;
    business_type: number;
    broker_id: number;
    registration_number?: string;
    engine_number?: string;
    chassis_number?: string;
    itms_flag: number;
    file_type: number;
    file_name: string;
    formatted_file_name?: string;
    parent_file_name?: string;
    cron_code: number;
    status: number;
    retry: number;
    s3_url: string;
    error_msg?: string;
    visit_id?: string;
    vehicle_type?: string;
    vehicle_sub_type?: string;
    dealer_name?: string;
    middle_ware_id?: string;
    policy_id?: string;
    source?: string;
    sub_source?: string;
    policy_start_date?: string;
    policy_end_date?: string;
    itms_status?: string;
    dealer_gcd_id?: string;
    pdf_split_transaction_id?: number;
    rn_year?: string;
    rn_month?: string;
    doc_id?: string;
    parser_split_id?: string;
    sheet_name?: string;
    sheet_id?: string;
    rn_parsed_premium?: any;
    bitly_url?: string;
    bitly_record_id?: string;
}

export interface IRnSheetRowData {
    _id?: string;
    policy_number?: string;
    business_type: number;
    registration_number?: string;
    insurer_rn_link: string;
    status: number;
    itms_flag: number;
    broker_name?: string;
    broker_id: number;
    insurer_name?: string;
    insurer_id: number;
    file_type: number;
    engine_number?: string;
    chassis_number?: string;
    rn_year?: string;
    rn_month?: string;
    doc_id?: string;
    sheet_name: string;
    error_message?: string;
    total_files_in_sheet?: number;
    error_code?: string;
    retry?: number;
}

export interface IRnFindCondition {
    cron_code: number;
    business_type: number;
    retry: number | { $lte: number };
    status: number | { $in: number[] };
}

export interface ISplitRnData {
    errors?: string;
    data?: string[];
    split_id: string;
}

export interface IRenewalNoticeDuplicacyCheck {
    tId?: string;
    policy_number?: string;
    itms_ticket_id?: string;
    chassis_number?: string;
    registration_number?: string;
    engine_number?: string;
}

export interface IRnAlertData {
    date: Date;
    doc_ids: string[];
    failed_ids_rn: string[];
    failed_ids_sheet: string[];
    escalation_level: number;
    resolved: number;
}
export interface IMergedStatusItem {
    insurer: string;
    merged_files_uploaded: number;
    single_files_extracted: number;
    merged_files_failed: number;
}
