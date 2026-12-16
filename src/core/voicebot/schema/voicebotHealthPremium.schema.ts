import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type VoiceBotHealthLeadDocument = VoiceBotHealthPremium & Document;

@Schema({ collection: "voicebot_health_premiums", timestamps: true })
export class VoiceBotHealthPremium {
    @Prop()
    itms_ticket_id: number;

    @Prop()
    premium_amount: number;

    @Prop()
    doc_id: string;

    @Prop()
    uploaded_by: string;
}

export const VoiceBotHealthLeadModel = SchemaFactory.createForClass(VoiceBotHealthPremium);
