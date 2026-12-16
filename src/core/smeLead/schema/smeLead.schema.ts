import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type SMELeadDocument = SMELead & Document;

@Schema({ collection: "sme_leads", timestamps: true })
export class SMELead {
    @Prop()
    request_id: string;

    @Prop()
    itms_ticket_id: number;

    @Prop()
    source: string;

    @Prop()
    sub_source: string;

    @Prop()
    medium: string;

    @Prop()
    businessType: string;

    // @Prop()
    // status: number;

    // @Prop()
    // subStatus: number;

    @Prop()
    productId: number;

    @Prop()
    productType: string;

    @Prop()
    policy_mode: string;

    @Prop()
    channel_iam_id: string;

    @Prop()
    customer_iam_id: string;

    @Prop()
    sum_insured: number;

    @Prop()
    policy_medium: string;

    @Prop()
    start_date: string;

    @Prop()
    end_date: string;

    @Prop()
    booking_date: string;

    @Prop()
    tenant_id: number;

    @Prop()
    insurerId: string;

    @Prop()
    middleware_lead_id: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    prev_premium_details: any;

    @Prop()
    risk_type: number;

    @Prop()
    insured_type: number;

    @Prop()
    email: string;

    @Prop()
    mobile: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    communicationDetails: any;

    @Prop()
    addonId: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    proposerDetails: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    selectedQuotesResponse: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    DocumentDetails: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    prevPolicyDetails: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    productDetails: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    stageError: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    renewalCommunication: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    renewalStatus: any;

    @Prop()
    retry: number;

    @Prop()
    stage: number;

    @Prop()
    status: string;

    @Prop()
    lmw_mongo_id: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    lmw_response: string;

    @Prop()
    pyp_start_date: string;

    @Prop()
    pyp_end_date: string;
}

export const SMELeadModel = SchemaFactory.createForClass(SMELead);
