import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type RenewBuyHealthLeadAuditDocument = RenewBuyHealthLeadAudit & Document;

@Schema({ collection: "renewbuy_health_lead_field_audits", timestamps: true })
export class RenewBuyHealthLeadAudit {
    @Prop()
    audit_key: string;

    @Prop()
    itms_ticket_id: number;

    @Prop()
    visit_id?: string;

    @Prop()
    health_lead_id?: string;

    @Prop()
    isRbRequest?: number;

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
    renewal_lms_id?: number;
}

export const RenewBuyHealthLeadAuditModel = SchemaFactory.createForClass(RenewBuyHealthLeadAudit);
