export interface IHealthProcessLeadPushReportCount {
    currYear: number;
    currMonth: string;
    insurerId: number;
    sourceName: string;
    countDataSource: string;
    pushedLeadCount?: number;
    eligibleLeadCount?: number;
    failedLeadCount?: number;
    progressLeadCount?: number;
    dialerPushedLeadCount?: number;
}

export interface ILeadPushAlertData {
    date: Date;
    doc_id: string;
    product_type: string;
    failed_lead_ids: string[];
    escalation_level: number;
    resolved: number;
}
