import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type SMEDeadLetterDocument = SMEDeadLetter & Document;

@Schema({ collection: "sme_dead_leads", timestamps: true })
export class SMEDeadLetter {
    @Prop()
    itms_ticket_id: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    data: any;

    // this will signify that lead is repushed or not via any medium
    @Prop()
    status: number;
}

export const SMEDeadLetterModel = SchemaFactory.createForClass(SMEDeadLetter);
