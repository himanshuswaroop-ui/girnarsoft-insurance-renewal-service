import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";
import * as mongoose from "mongoose";
export type PartnerEmailDocument = PartnerEmail & Document;

@Schema({ collection: "partner_communication_emails", timestamps: true })
export class PartnerEmail {
    @Prop({ type: Types.ObjectId, default: () => new Types.ObjectId() })
    _id: Types.ObjectId;

    @Prop({ type: Number })
    dealer_id: number;

    @Prop({ type: String })
    gcd_code: string;

    @Prop({ type: String })
    partner_name: string;

    @Prop({ type: String })
    partner_email: string;

    @Prop({ type: Number })
    stage: number;

    @Prop({ type: String })
    frequency: string;

    @Prop({ type: String })
    startDate: string;

    @Prop({ type: String })
    endDate: string;

    @Prop({ type: Number })
    timeRange: number;

    @Prop({ type: String })
    product_type: string;

    @Prop({ type: Number })
    comp_policy_count: number;

    @Prop({ type: Number })
    od_policy_count: number;

    @Prop({ type: Number })
    tp_policy_count: number;

    @Prop({ type: Number })
    health_policy_count: number;

    @Prop({ type: String })
    attachment_link: string;

    @Prop({ type: String })
    successSentTime: string[];

    @Prop({ type: String })
    failSentTime: string[];

    @Prop({ type: String })
    eventClicks: string[];

    @Prop({ type: String })
    sheetClicks: string[];

    @Prop({ type: Number })
    attempts: number;

    @Prop({ type: String })
    firstTrigger: string;

    @Prop({ type: String })
    secondTrigger: string;

    @Prop({ type: Boolean })
    firstTrigged: boolean;

    @Prop({ type: Boolean })
    secondTrigged: boolean;

    @Prop({ type: String })
    error: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    additionalObj: Record<string, any>;
}

export const PartnerEmailModel = SchemaFactory.createForClass(PartnerEmail);
