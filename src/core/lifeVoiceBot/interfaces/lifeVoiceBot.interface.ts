export type LifeVoiceBotDateValue = string | Date;
export type LifeVoiceBotNullable<T> = T | null;
export type LifeVoiceBotTermValue = string | number;

export interface ILifeVoiceBotQueueData {
    policy_number: string;
    itms_ticket_id: number;
    customer_name: string;
    email_encrypted?: LifeVoiceBotNullable<string>;
    mobile_encrypted: LifeVoiceBotNullable<string>;
    policy_start_date: LifeVoiceBotDateValue;
    policy_end_date: LifeVoiceBotDateValue;
    premium_payment_term: LifeVoiceBotNullable<LifeVoiceBotTermValue>;
    policy_status: LifeVoiceBotNullable<string>;
    ecs_status: LifeVoiceBotNullable<string>;
    plan_type: LifeVoiceBotNullable<string>;
    insurer_name: LifeVoiceBotNullable<string>;
    insurer_id: LifeVoiceBotNullable<number>;
    plan_name: LifeVoiceBotNullable<string>;
    sub_plan_name: LifeVoiceBotNullable<string>;
    premium_frequency: LifeVoiceBotNullable<string>;
    sum_assured: LifeVoiceBotNullable<number>;
    collected_amount?: LifeVoiceBotNullable<string>;
    ptd: LifeVoiceBotDateValue;
    is_rb_request?: LifeVoiceBotNullable<number>;
}

export interface ILifeVoiceBotApiVariables {
    premium: string;
    policy_number: string;
    customer_name: string;
    policy_start_date: string;
    policy_end_date: string;
    payment_term_years: number | string;
    payment_end_date: string;
    policy_type: string;
    insurer_name: string;
    insurer_plan_name: string;
    frequency: string;
    mis_ptd: string;
    sum_insured: string;
    ITMS_ID: number | string;
    enach: string;
    policy_status: string;
    t_date: string;
}

export interface ILifeVoiceBotOutboundPayload {
    phone_number: string;
    agent_id: string;
    organisation_id: string;
    campaign_id: string;
    variables: ILifeVoiceBotApiVariables;
    skipBusinessHours: boolean;
    delayInMinutes: number;
    uniqueIdentifier: string;
    priority: boolean;
}
