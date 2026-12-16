export interface ILifeLeadQueueData {
    reminder_id?: number;
    mobile?: string;
    source?: string;
    sub_source?: string;
    ticket_id?: number | string;
    payment_till_date?: string;
    ptd?: string;
    frequency?: string;
    first_name?: string;
    last_name?: string;
    email_id?: string;
    insurer_name?: string;
    plan_name?: string;
    middelware_id?: number | string;
    policy_number?: string;
    insurer_id?: number;
    policy_start_date?: string;
    policy_end_date?: string;
    plan_type?: string;
    ecs_type?: number;
    booked_by?: string | null;
    premium_payment_term?: number | string;
    dob?: string;
    policy_doc_path?: string;
    payment_link?: string;
    policy_medium?: string;
    customer_address?: string;
    dealer_id?: number;
    is_rb?: number;
    is_dst?: number;
    base_premium?: string | number | null;
}

export interface ILifeLeadLmwPayload {
    ticket_id: number;
    payment_till_date: string;
    plan_type: string;
    insurer_name: string;
    insurer_id: number | string;
    first_name: string;
    last_name: string;
    plan_name: string;
    policy_number: string;
    dob: string;
    payment_link: string;
    policy_doc_path: string;
    source: string;
    sub_source: string;
    mobile: string;
    policy_medium: string;
    dealer_id: number;
    ecs_type: number;
    frequency: string;
    policy_start_date: string;
    base_premium?: string;
}
