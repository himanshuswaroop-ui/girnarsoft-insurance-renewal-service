import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
export type HealthLeadCountDocument = HealthLeadCount & Document;

@Schema({ collection: "health_leads_count", timestamps: true })
export class HealthLeadCount {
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

export const HealthLeadCountModel = SchemaFactory.createForClass(HealthLeadCount);
