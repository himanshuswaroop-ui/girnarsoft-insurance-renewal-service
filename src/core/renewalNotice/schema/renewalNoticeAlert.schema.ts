import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type RenewalNoticeAlertDocument = RenewalNoticeAlert & Document;

@Schema({ collection: "renewal_notice_alerts", timestamps: true })
export class RenewalNoticeAlert {
    @Prop({ type: Date })
    date: Date;

    @Prop({ type: [String] })
    doc_ids: string[];

    @Prop({ type: [String] })
    failed_ids_rn: string[];

    @Prop({ type: [String] })
    failed_ids_sheet: string[];

    @Prop({ type: Number })
    escalation_level: number;

    @Prop({ type: Number })
    resolved: number;
}

export const RenewalNoticeAlertModel = SchemaFactory.createForClass(RenewalNoticeAlert);
