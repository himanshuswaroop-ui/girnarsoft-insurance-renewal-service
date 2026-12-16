export interface ILifePersistencyQueueData {
    policy_number?: string;
    parent_ticket_id?: number;
    insurer_id?: number;
    insurer_name?: string;
}

export interface IFetchLifeBrokeragePayload {
    policy_number?: string;
    insurer_id?: number;
}

export interface IInsurerErrorMetrics {
    notProcessedPercentage: number;
    apiHitErrorPercentage: number;
    cycleDeviationPercentage: number;
}

export interface IErrorDataByPeriod {
    [insurerId: string]: IInsurerErrorMetrics;
}

export interface IErrorData {
    today: IErrorDataByPeriod;
    lastWeek: Record<string, IInsurerErrorMetrics>;
    lastMonth?: IErrorDataByPeriod;
}
