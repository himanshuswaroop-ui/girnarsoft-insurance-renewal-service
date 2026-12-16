import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type VoiceBotMotorPremiumDocument = VoiceBotMotorPremium & Document;

@Schema({ collection: "voicebot_motor_premiums", timestamps: true })
export class VoiceBotMotorPremium {
    @Prop()
    itms_ticket_id: number;

    @Prop()
    premium_amount: number;

    @Prop()
    doc_id: string;

    @Prop()
    uploaded_by: string;
}

export const VoiceBotMotorPremiumModel = SchemaFactory.createForClass(VoiceBotMotorPremium);
