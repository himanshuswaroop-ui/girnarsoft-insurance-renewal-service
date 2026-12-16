import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";
import { Constants } from "src/config/constants/constants";

export type LifeLeadDocument = LifeLead & Document;

@Schema({ collection: "life_leads", timestamps: true, strict: false })
export class LifeLead {
    @Prop({ type: Number })
    reminder_id?: number;

    @Prop({ type: String })
    mobile?: string;

    @Prop({ type: String })
    source?: string;

    @Prop({ type: Number, required: true, index: true })
    ticket_id: number;

    @Prop({ type: String })
    payment_till_date?: string;

    @Prop({ type: String })
    frequency?: string;

    @Prop({ type: String })
    first_name?: string;

    @Prop({ type: String })
    last_name?: string;

    @Prop({ type: String })
    email_id?: string;

    @Prop({ type: String })
    insurer_name?: string;

    @Prop({ type: String })
    plan_name?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    middelware_id?: any;

    @Prop({ type: String })
    policy_number?: string;

    @Prop({ type: Number })
    insurer_id?: number;

    @Prop({ type: String })
    policy_start_date?: string;

    @Prop({ type: String })
    policy_end_date?: string;

    @Prop({ type: String })
    plan_type?: string;

    @Prop({ type: Number })
    ecs_type?: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    booked_by?: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    premium_payment_term?: any;

    @Prop({ required: true, default: Constants.LIFE_LEAD_STATUS.NEW })
    status: number;

    @Prop({ required: true, default: 0 })
    retry: number;

    @Prop({ type: String })
    dob: string;

    @Prop({ type: String })
    sub_source?: string;

    @Prop({ type: String })
    policy_doc_path?: string;

    @Prop({ type: String })
    payment_link?: string;

    @Prop()
    error?: string;

    @Prop({ type: String })
    policy_medium?: string;

    @Prop({ type: String })
    customer_address?: string;

    @Prop({ type: String })
    lmw_mongo_id?: string;

    @Prop({ type: Number })
    dealer_id?: number;

    @Prop({ type: Number, default: 0 })
    is_rb?: number;

    @Prop({ type: Number, default: 0 })
    is_dst?: number;

    @Prop({ type: String })
    base_premium?: string | null;
}

export const LifeLeadModel = SchemaFactory.createForClass(LifeLead);
LifeLeadModel.index({ ticket_id: 1, payment_till_date: 1 });
