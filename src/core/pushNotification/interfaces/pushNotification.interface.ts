export interface IWeeklyOrDailyCountEvent {
    motor_nop: number;
    health_nop: number;
    total_nop: number;
    date: string;
}

export interface IRenewalPendingCustNameEvent {
    customerNames: string[];
    date: string;
}

export interface IRenewalPendingRegNoEvent {
    motorRegNumbers: string[];
    date: string;
}

export type IUnionEventData = IWeeklyOrDailyCountEvent | IRenewalPendingCustNameEvent | IRenewalPendingRegNoEvent;
