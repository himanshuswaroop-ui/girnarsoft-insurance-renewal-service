import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type SMEFailedLeadDocument = SMEFailedLead & Document;

@Schema({ collection: "sme_failed_leads", timestamps: true })
export class SMEFailedLead {
    @Prop()
    itms_ticket_id: number;

    @Prop()
    stage: number;

    @Prop()
    retry: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    error: any;

    // @Prop()
    // errorMsg: string;

    // this will signify that lead is repushed or not via any medium
    @Prop()
    status: number;
}

export const SMEFailedLeadModel = SchemaFactory.createForClass(SMEFailedLead);
