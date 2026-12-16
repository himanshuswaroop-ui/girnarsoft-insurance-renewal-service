export interface IContactDetailsUpdateDoc {
    _id?: string;
    itms_id: string;
    lms_id?: number;
    exp_date?: string;
    previous_contact_number?: string;
    previous_email?: string;
    updated_contact_number?: string;
    updated_email?: string;
    update_contact_status?: boolean;
    update_email_status?: boolean;
    doc_id: string;
    stage?: number;
    status: number;
    uploaded_by?: string;
    errorMsg?: string;
    upload_source?: string; //lms_lead_id or itms_id
    retry: number;
    lmw_mongo_id?: string;
    encryptedEmail?: string;
    encryptedMobile?: string;
    motor_lead_id?: string;
    sheet_name?: string;
    lob?: string;
    lead_source?: string; //B2B, B2C
    ulms_lead_id?: number;
    masked_mobile?: string;
    masked_email?: string;
    dialer_status?: string;
}

export interface InputDto<Params, File> {
    params?: Params;
    file?: File;
}

export interface IContactUpdateQueueObj {
    lms_id: number;
    updated_contact_number: string;
    updated_email: string;
    update_contact_status: boolean;
    update_email_status: boolean;
    doc_id: string;
    stage: number;
    status: number;
    uploaded_by?: string;
    errorMsg?: string;
    upload_source?: string; //lms_lead_id or itms_id
}

export interface IContactDetailsUpdateSheet {
    sheet_name: string;
    doc_id: string;
    uploaded_by: string;
    is_report_sent?: boolean;
    total_records?: number;
    processed_records?: number;
    // is_processed?: boolean;
    lob: string;
}
