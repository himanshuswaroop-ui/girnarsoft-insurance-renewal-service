import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type LeadPushAlertDocument = LeadPushAlert & Document;

@Schema({ collection: "lead_push_alerts", timestamps: true })
export class LeadPushAlert {
    @Prop({ type: Date })
    date: Date;

    @Prop({ type: String })
    doc_id: string;

    @Prop({ type: String })
    product_type: string;

    @Prop({ type: [String] })
    failed_lead_ids: string[];

    @Prop({ type: Number })
    escalation_level: number;

    @Prop({ type: Number })
    resolved: number;
}

export const LeadPushAlertModel = SchemaFactory.createForClass(LeadPushAlert);
