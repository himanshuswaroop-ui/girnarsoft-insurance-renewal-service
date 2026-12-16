import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as mongoose from "mongoose";

export type LifeInsurancePaymentReminderDocument = LifeInsurancePaymentReminder & Document;

@Schema({ collection: "life_insurance_payment_reminders", timestamps: true })
export class LifeInsurancePaymentReminder {
    @Prop({ required: true, index: true })
    ticket_id: number;

    @Prop({ required: true })
    last_payment_till_date: string;

    @Prop({ required: true })
    frequency: string;

    @Prop({ required: true, default: "ACTIVE", index: true })
    status: string;

    @Prop({ type: [mongoose.Schema.Types.Mixed], default: [] })
    reminders_sent: any[];

    @Prop({ required: true, index: true })
    next_eligible_date: string;

    @Prop({ required: true })
    expired_on: string;

    @Prop()
    closed_reason?: string;

    @Prop()
    closed_on?: Date;

    @Prop()
    ptd_last_checked_at?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    metadata?: any;
}
export const LifeInsurancePaymentReminderModel = SchemaFactory.createForClass(LifeInsurancePaymentReminder);
