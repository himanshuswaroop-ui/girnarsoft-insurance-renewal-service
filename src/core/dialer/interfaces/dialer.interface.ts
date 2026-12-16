export interface InputDto<body, file> {
    body?: body;
    file?: file;
}

export interface IExcelInputData {
    itmsTicketId?: number;
}

export interface IDialerData {
    _id?: string;
    itms_ticket_id?: number;
    lob?: string;
    doc_id?: string;
    name?: string;
    customer_list_id?: number;
    dealer_id?: number;
    stage?: number;
    status?: string;
    source?: string;
    phone_number?: string;
    email?: string;
    error?: any;
    dealer_list_id?: number;
    gcd_code?: string;
    is_notified?: boolean;
    file_doc_id?: string;
    file_name?: string;
    first_name?: string;
    last_name?: string;
}

export interface IItmsData {
    dealerGcdId: string;
    dealerId: number;
    dealerFirstName: string;
    dealerLastName: string;
}

export interface IDialerLeadApiData {
    email: string;
    phone_number: string;
    first_name: string;
    last_name: string;
    vendor_lead_code: number | string;
    source_id: string | number;
    list_id: number;
    postal_code: string;
    title: string;
    rank: string;
}
