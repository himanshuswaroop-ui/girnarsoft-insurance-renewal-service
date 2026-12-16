export interface IPmsMotorPolicyList {
    ticketType: string;
    getAll: string;
    registrationNumber?: string;
    policyNumber?: string;
    policyId?: string;
    engineNo?: string;
    chasisNo?: string;
}

export interface IPmsMotorPolicyListResponse {
    id: string;
    requestId: string;
    policySource: string;
    policySubSource: string;
    middlewareId: string;
    policyNumber: string;
    policyStartDate: Date;
    policyEndDate: Date;
    odPolicyStartDate: string;
    odPolicyEndDate: string;
    tpPolicyStartDate: Date;
    tpPolicyEndDate: Date;
    statusId: number;
    subStatusId: number;
    registrationNo: string;
    engineNo: string;
    chassisNo: string;
    vehicleType: string;
    vehicleSubType: string;
    custFirstName: string;
    custLastName: string;
    custMobile: string;
    custEmail: string;
    dealerGcdId: string;
    dealerId: number;
    dealerOrg: string;
    dealerFirstName: string;
    dealerLastName: string;
}

export interface IPmsPolicyCountReqParams {
    productType: string;
    startDate?: string;
    endDate?: string;
    insurerId?: number;
}

export interface IPmsPolicyCountResponse {
    eligibleLeadCount: string;
    pushedLeadCount: string;
    insurerId?: number;
}
