export interface IConfig {
    config_name: string;
    config_value: any;
    status: number;
    productType?: string;
}

export interface ICommunicationConfig {
    config_name: string;
    config_value: any;
    communication_medium: number;
    status: number;
    product_type?: string;
    frequency?: number;
    business_source?: string;
}

export interface ICommunicationB2BData {
    customer_name: string;
    dealer_id: number;
    customer_email: string;
    previous_insurer_name: string;
    partner_name?: string;
    itms_ticket_id?: number;
    expiry_date: string;
}

export interface ICommunicationRenewalNoticeAlert {
    config_name: string;
    config_value: any;
    status: number;
    product_type?: string;
    communication_medium?: number;
    frequency?: number;
}

export interface ICommunicationLeadPushAlert {
    config_name: string;
    config_value: any;
    status: number;
    product_type?: string;
    communication_medium?: number;
    frequency?: number;
}
export interface ICommunicationContactDetailsUpdate {
    config_name: string;
    config_value: any;
    status: number;
    product_type?: string;
    communication_medium?: number;
    frequency?: number;
}
