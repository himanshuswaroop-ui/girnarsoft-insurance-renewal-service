import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type HealthRenewalTaggingFailedDocument = HealthRenewalTaggingFailed & Document;

@Schema({ collection: "health_renewal_tagging_failed_leads", timestamps: true })
export class HealthRenewalTaggingFailed {
    @Prop({ index: true, unique: true })
    itms_ticket_id: number;

    @Prop()
    policy_type: string;

    @Prop()
    insurer_name: string;

    @Prop()
    case_type: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    policy_start_date: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    policy_end_date: any;

    @Prop()
    policy_tenure: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    booking_date: any;

    @Prop()
    previous_policy_no: string;

    @Prop()
    failed_reason: string;

    @Prop()
    policy_document_url: string;

    @Prop({ type: Boolean, default: false })
    tagged_status: boolean;

    // Auto-retry (repush) of the tagging via PMS. Docs created before these fields existed don't have them,
    // so the repush crons' { repush_attempts: 0 | 1 } filters never pick them.
    @Prop({ type: Boolean, default: false })
    is_repushed: boolean;

    // 0 = not retried, 1 = first repush cron done (48h), 2 = second repush cron done (5 days), no further retries
    @Prop({ type: Number, default: 0 })
    repush_attempts: number;

    @Prop()
    repushed_at: Date;

    @Prop()
    repush_response: string;
}

export const HealthRenewalTaggingFailedModel = SchemaFactory.createForClass(HealthRenewalTaggingFailed);
HealthRenewalTaggingFailedModel.index({ repush_attempts: 1, tagged_status: 1, createdAt: 1 });
