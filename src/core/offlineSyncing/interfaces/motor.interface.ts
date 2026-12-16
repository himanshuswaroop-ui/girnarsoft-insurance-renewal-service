export interface IMotorOfflineData {
    _id?: string;
    registration_number?: string;
    engine_number: string;
    chasis_number: string;
    itms_ticket_id: string;
    previous_itms_ticket_id?: string;
    source: string;
    sub_source?: string;
    lmw_response?: any;
    retry: number;
    status: number;
    insurerId?: number;
    policy_medium?: string;
}

export interface IMotorOfflineInputData {
    registrationNumber?: string;
    engineNumber: string;
    chasisNumber: string;
    itmsTicketId: string;
    previousItmsTicketId: string;
    source: string;
    subSource?: string;
    insurerId?: number;
    policyMedium: string;
}
