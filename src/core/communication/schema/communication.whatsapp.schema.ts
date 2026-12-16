// schema for common communication if any
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type CommunicationsWhatsappLeadDocument = CommunicationsWhatsappLead & Document;

@Schema({ collection: "communications_whatsapp_leads", timestamps: true })
export class CommunicationsWhatsappLead {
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

export const CommunicationWhatsappLeadModel = SchemaFactory.createForClass(CommunicationsWhatsappLead);
