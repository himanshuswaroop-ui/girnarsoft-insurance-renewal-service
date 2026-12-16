export interface IHealthRenewalTaggingFailedDoc {
    _id?: string;
    itms_ticket_id: number;
    policy_type?: string;
    insurer_name?: string;
    case_type?: string;
    policy_start_date?: any;
    policy_end_date?: any;
    policy_tenure?: number;
    booking_date?: any;
    previous_policy_no?: string;
    failed_reason?: string;
    policy_document_url?: string;
    tagged_status?: boolean;
    is_repushed?: boolean;
    repush_attempts?: number;
    repushed_at?: Date;
    repush_response?: string;
    createdAt?: Date;
}
