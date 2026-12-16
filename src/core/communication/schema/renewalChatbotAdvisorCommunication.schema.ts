import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type RenewalChatbotAdvisorCommnicationLeadDocument = RenewalChatbotAdvisorCommnicationLead & Document;

@Schema({ collection: "renewal_chatbot_advisor_communication", timestamps: true })
export class RenewalChatbotAdvisorCommnicationLead {
    @Prop({ type: Number, default: 0 })
    status: number;

    @Prop({ type: String })
    product_type: string;

    @Prop({ type: String })
    lead_id: string;

    @Prop({ type: String })
    dealer_id: string;

    @Prop({ type: String })
    partner_email: string;

    @Prop({ type: String })
    template_name: string;

    @Prop({ type: String })
    chatbot_query_key: string;

    @Prop({ type: String })
    gcd_code: string;
}

export const RenewalChatbotAdvisorCommnicationLeadModel = SchemaFactory.createForClass(
    RenewalChatbotAdvisorCommnicationLead,
);
