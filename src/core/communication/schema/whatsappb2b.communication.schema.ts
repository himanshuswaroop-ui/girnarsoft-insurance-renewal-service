import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";

export type WhatsAppB2BCommunicationDocument = WhatsAppB2BCommunicationLead & Document;

@Schema({ collection: "whatsapp_b2b_communication_lead", timestamps: true })
export class WhatsAppB2BCommunicationLead {
    @Prop({ type: Types.ObjectId })
    _id: Types.ObjectId;

    @Prop({ type: Number })
    itms_ticket_id: number;

    @Prop({ type: String })
    product_type: string;

    @Prop({ type: String })
    whatsapp_template_name: string;

    @Prop({ type: String })
    advisor_email: string;

    @Prop({ type: String })
    user_type: string;

    @Prop({ type: String })
    mobile: string;

    @Prop({ type: String })
    doc_id: string;

    @Prop({ type: String })
    visit_id: string;

    @Prop({ type: String })
    customer_name: string;

    @Prop({ type: String })
    uploaded_by: string;

    @Prop({ type: Number })
    status: number;

    @Prop({ type: Number, default: 1 })
    is_active: number;

    @Prop({ type: Number, default: 0 })
    frequency_sent: number;

    @Prop({ type: [String] })
    communication_sent_type: string[];

    @Prop({ type: Number, default: 0 })
    retry: number;

    @Prop({ type: String })
    last_sent_date: string;

    @Prop({ type: String })
    policy_end_date: string;

    @Prop({ type: String })
    registration_number: string;

    @Prop({ type: [String] })
    previously_communication_sent_responses: string[];

    @Prop({ type: Number, default: 0 })
    advisor_assigned_response: number;

    @Prop({ type: String })
    failed_reason: string;

    @Prop({ type: String })
    policy_number: string;

    @Prop({ type: String })
    renewal_link: string;
}

export const WhatsAppB2BCommunicationLeadModel = SchemaFactory.createForClass(WhatsAppB2BCommunicationLead);
