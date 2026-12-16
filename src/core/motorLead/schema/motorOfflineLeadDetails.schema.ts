import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
export type MotorOfflineLeadDetailsDocument = MotorOfflineLeadDetails & Document;

@Schema({ collection: "motor_offline_mobile_email_updates", timestamps: true })
export class MotorOfflineLeadDetails {
    @Prop({ type: Number })
    itms_ticket_id: number;

    @Prop({ type: Number })
    online_itms_ticket_id: number;

    @Prop({ type: String })
    previous_mobile_number?: string;

    @Prop({ type: String })
    previous_mobile_number_decrypted: string;

    @Prop({ type: String })
    previous_email_id?: string;

    @Prop({ type: String })
    previous_email_id_decrypted: string;

    @Prop({ type: String })
    updated_mobile_number?: string;

    @Prop({ type: String })
    updated_mobile_number_decrypted: string;

    @Prop({ type: String })
    updated_email_id?: string;

    @Prop({ type: String })
    updated_email_id_decrypted: string;
}

export const MotorOfflineLeadDetailsModel = SchemaFactory.createForClass(MotorOfflineLeadDetails);
