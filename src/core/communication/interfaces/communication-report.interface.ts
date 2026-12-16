export interface ICommUtmFailureDump {
    itms_id: number;
    communication_campaign: string;
    communication_medium: string;
    frequency?: string;
    failure_reason: string;
    sent_date?: string;
}
