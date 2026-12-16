import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
export type MotorLeadCountDocument = MotorLeadCount & Document;

@Schema({ collection: "motor_leads_count", timestamps: true })
export class MotorLeadCount {
    @Prop({ type: Number })
    insurer_id: number;

    @Prop({ type: String })
    insurer_name?: string;

    @Prop({ type: Number })
    expiry_year: number;

    @Prop({ type: String })
    expiry_month: string;

    @Prop({ type: Number })
    montly_count: number;

    @Prop({ type: Number })
    pushedLeadCount: number;

    @Prop({ type: Number })
    failedLeadCount: number;
}

export const MotorLeadCountModel = SchemaFactory.createForClass(MotorLeadCount);
