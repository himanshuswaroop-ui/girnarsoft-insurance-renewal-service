import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type RenewBuyMotorLeadAuditDocument = RenewBuyMotorLeadAudit & Document;

@Schema({ collection: "renewbuy_motor_lead_field_audits", timestamps: true })
export class RenewBuyMotorLeadAudit {
    @Prop()
    audit_key: string;

    @Prop()
    itms_ticket_id: number;

    @Prop()
    registration_number?: string;

    @Prop()
    renewal_policy_type?: string;

    @Prop()
    prev_policy_type?: string;

    @Prop()
    policy_medium?: string;

    @Prop()
    isRbRequest?: number;

    @Prop()
    motor_lead_id?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    missing_fields?: any[];

    @Prop()
    missing_field_count?: number;

    @Prop()
    final_status?: string;

    @Prop()
    stage?: number;

    @Prop()
    retry?: number;

    @Prop()
    errorMsg?: string;

    @Prop()
    error_code?: string;

    @Prop()
    lmw_mongo_id?: string;

    @Prop()
    lms_lead_id?: number;

    @Prop()
    pos_token?: string;
}

export const RenewBuyMotorLeadAuditModel = SchemaFactory.createForClass(RenewBuyMotorLeadAudit);
