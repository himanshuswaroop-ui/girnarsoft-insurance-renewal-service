// schema for common communication if any
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type CommunicationsSMSLeadDocument = CommunicationsSMSLead & Document;

@Schema({ collection: "communications_sms_leads", timestamps: true })
export class CommunicationsSMSLead {
    @Prop({ type: String })
    _id: string;

    @Prop({ type: Number, default: 0 })
    status: number;

    @Prop({ type: String })
    product_type: string;

    @Prop({ type: Number })
    itms_ticket_id: number;

    @Prop({ type: Number })
    remaining_days: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    response: any;

    @Prop({ type: String })
    business_source: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    data: any;

    @Prop({ type: Number, default: 0 })
    retry: number;

    @Prop({ type: String, default: "" })
    trackingId: string;
}

export const CommunicationSMSLeadModel = SchemaFactory.createForClass(CommunicationsSMSLead);
