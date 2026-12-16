import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type MotorLeadReconDocument = MotorLeadRecon & Document;

// Leads marked as pushed in ITMS but missing in motor_leads (silently dropped between PMS and this service)
@Schema({ collection: "motor_leads_recon", timestamps: true })
export class MotorLeadRecon {
    @Prop()
    ticket_id: number;

    // same value as motor_leads.itms_ticket_id
    @Prop()
    policy_id: number;

    // TP | OD
    @Prop()
    lead_push_type: string;

    // DETECTED | IN_PROGRESS | PUSHED | RESOLVED | SKIPPED | FAILED
    @Prop()
    status: string;

    // when the repush cron claimed the row (status IN_PROGRESS)
    @Prop()
    picked_at: Date;

    @Prop({ default: 0 })
    attempts: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    last_response: any;

    @Prop()
    first_detected_at: Date;

    @Prop()
    last_attempt_at: Date;

    @Prop()
    resolved_at: Date;
}

export const MotorLeadReconModel = SchemaFactory.createForClass(MotorLeadRecon);
MotorLeadReconModel.index({ policy_id: 1, lead_push_type: 1 }, { unique: true } as any);
MotorLeadReconModel.index({ lead_push_type: 1, status: 1, first_detected_at: 1 });
