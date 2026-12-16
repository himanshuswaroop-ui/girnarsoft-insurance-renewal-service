import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type HealthFailedLeadDocument = HealthFailedLead & Document;

@Schema({ collection: "health_failed_leads", timestamps: true })
export class HealthFailedLead {
    @Prop()
    itms_ticket_id: number;

    @Prop()
    stage: number;

    @Prop()
    retry: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    error: any;

    // @Prop()
    // errorMsg:string;

    // this will signify that lead is repushed or not via any medium
    @Prop()
    status: number;
}

export const HealthFailedLeadModel = SchemaFactory.createForClass(HealthFailedLead);
