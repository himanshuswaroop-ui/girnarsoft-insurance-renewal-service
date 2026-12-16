export enum ReminderFrequency {
    MONTHLY = "Monthly",
    QUARTERLY = "Quarterly",
    HALF_YEARLY = "Half Yearly",
    YEARLY = "Yearly",
}

export enum ReminderStatus {
    ACTIVE = "ACTIVE",
    CLOSED = "CLOSED",
}

export enum CommunicationStatus {
    PENDING = "PENDING",
    SENT = "SENT",
    FAILED = "FAILED",
}

export enum CommunicationType {
    SMS = "SMS",
    WHATSAPP = "WHATSAPP",
    EMAIL = "EMAIL",
}

export enum ReminderType {
    T_7 = "T-7",
    T_15 = "T-15",
    T_30 = "T-30",
    T_0 = "T-0",
}

export interface ILifeInsurancePaymentReminder {
    _id?: string;
    ticket_id: number;
    last_payment_till_date: string;
    frequency: ReminderFrequency;
    status: ReminderStatus;
    reminders_sent: IReminderSent[];
    next_eligible_date: string;
    comm_status: CommunicationStatus;
    expired_on: string;
    closed_reason?: string;
    closed_on?: string;
    metadata?: any;
    created_at?: Date;
    updated_at?: Date;
}

export interface IReminderSent {
    reminder_type: ReminderType | string;
    sent_on: Date;
    communication_type?: CommunicationType;
    status?: CommunicationStatus;
}

export interface IReminderConfig {
    frequency: ReminderFrequency;
    offsets: number[]; // [7, 15] for T+7, T+15
    maxRemindersPerPeriod?: number;
}
