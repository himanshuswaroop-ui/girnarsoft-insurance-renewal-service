export interface IHealthFailedLeadDoc {
    itms_ticket_id: number;
    stage: number;
    retry: number;
    error: any;
    // errorMsg: string;
    status: number;
}

export interface IHealthDeadLetterLeadDoc {
    itms_ticket_id: number;
    data: any;
    status: number;
}
