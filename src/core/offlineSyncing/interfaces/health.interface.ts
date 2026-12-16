import { HealthOfflineSyncStatusCode } from "../schema/health.schema";
export interface IHealthOfflineData {
    _id?: string;
    previous_policy_number: string;
    itms_ticket_id: string;
    previous_itms_ticket_id?: string;
    source: string;
    sub_source?: string;
    lmw_response?: any;
    retry: number;
    status: HealthOfflineSyncStatusCode;
    insurerId?: number;
}

export interface IHealthOfflineInputData {
    previousPolicyNumber: string;
    itmsTicketId: string;
    previousItmsTicketId?: string;
    source: string;
    subSource?: string;
    insurerId?: number;
}
