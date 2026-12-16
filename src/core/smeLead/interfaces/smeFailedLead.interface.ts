export interface ISMEFailedLeadDoc {
    itms_ticket_id: number;
    stage: number;
    retry: number;
    error: any;
    // errorMsg: string;
    status: number;
}

export interface ISMEDeadLetterLeadDoc {
    itms_ticket_id: number;
    data: any;
    status: number;
}
