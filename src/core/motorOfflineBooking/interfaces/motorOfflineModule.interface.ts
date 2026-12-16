export interface InputDto<body, file> {
    body?: body;
    file?: file;
}

export interface IMotorOfflineData {
    _id?: string;
    itms_ticket_id?: number;
    lms_id: string;
    first_name: string;
    last_name: string;
    registration_number: string;
    policy_number: string;
    policy_doc: string;
    stage?: number;
    premium: string | number;
    vehicle_type: string | number;
    customer_mobile: string | number;
    offline_create_response?: any;
    offline_booking_response?: any;
    lms_booked_response?: any;
}

export interface IParsedData {
    name?: string;
    registration_number?: string;
    policy_number?: string;
    policy_url: string;
    premium?: string | number;
    vehicle_type?: string | number;
    address?: string;
    pincode?: number;
    vehicle_sub_type_id?: string | number;
    insurer_id?: string | number;
    engine_number?: string | number;
    chassis_number?: string | number;
    fuel_type?: string | number;
    variant_id?: string | number;
    prev_insurer_id?: string | number;
    make_id?: string | number;
    seating_capacity?: string | number;
    rto_code?: string;
    insurer_name?: string;
    ncb_percent?: string | number;
    idv?: string | number;
    od_premium?: string | number;
    policy_start_date?: string | Date;
    policy_end_date?: string | Date;
    total_tp_premium?: string | number;
    policy_issued_date?: string | number;
    total_tax?: string | number;
    total_premium?: string | number;
    policy_type?: string;
}

export interface ILmsData {
    lead_id: string;
    registration_number?: string;
    vehicle_type?: string | number;
    customer_mobile?: string | number;
    customer_city_id?: string | number;
    make_id?: string | number;
    model_id?: string | number;
    variant_id?: string | number;
    prev_insurer_id?: string | number;
    engine_number?: string | number;
    chassis_number?: string | number;
    registration_date?: string | Date;
    engine_capacity?: string | number;
    manufacturing_date?: string | Date;
    customer_firstname?: string;
    customer_lastname?: string;
    customer_name?: string;
    customer_email?: string;
}
