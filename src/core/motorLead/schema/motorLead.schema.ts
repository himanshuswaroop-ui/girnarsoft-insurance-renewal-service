import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

import { Document } from "mongoose";
import * as mongoose from "mongoose";
import { Constants } from "src/config/constants/constants";
export type MotorLeadDocument = MotorLead & Document;

@Schema({ collection: "motor_leads", timestamps: true })
export class MotorLead {
    @Prop()
    itms_ticket_id: number;

    @Prop()
    lmw_mongo_id: string;

    @Prop()
    lms_lead_id: number;

    @Prop()
    mobile_number: string;

    @Prop()
    mobile_number_decrypted: string;

    @Prop()
    customer_name: string;

    @Prop()
    customer_email: string;

    @Prop()
    customer_email_decrypted: string;

    @Prop()
    registration_number: string;

    @Prop()
    central_make_id: string;

    @Prop()
    central_model_id: string;

    @Prop()
    central_version_id: string;

    @Prop()
    central_make_name: string;

    @Prop()
    central_model_name: string;

    @Prop()
    central_version_name: string;

    @Prop()
    case_type: string;

    @Prop()
    manufacturing_date: string;

    @Prop()
    registration_date: string;

    @Prop()
    manufacturing_year: string;

    @Prop()
    vehicle_category: string;

    @Prop()
    vehicle_sub_category?: string;

    @Prop()
    vehicle_sub_type?: string;

    @Prop()
    fuel_type: string;

    @Prop()
    cc: string;

    @Prop()
    make_model_name: string;

    @Prop()
    rto_code: string;

    @Prop()
    rto_name: string;

    @Prop()
    renewal_doc_url: string;

    @Prop()
    renewal_notice_file_name: string;

    @Prop()
    rto_city_id: string;

    @Prop()
    rto_city_name: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    previous_insurer_id: any; // mongoose.Schema.Types.Mixed;

    @Prop()
    previous_insurer_name: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    pyp_start_date: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    pyp_end_date: any; // mongoose.Schema.Types.Mixed;

    @Prop()
    pyp_year_claim_taken: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    prev_ncb_percent: any; // mongoose.Schema.Types.Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    prev_idv: mongoose.Schema.Types.Mixed;

    @Prop()
    prev_policy_type: string;

    @Prop()
    prev_premium: mongoose.Schema.Types.Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    policy_start_date: any; // mongoose.Schema.Types.Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    policy_end_date: any; // mongoose.Schema.Types.Mixed;

    @Prop()
    lead_type: string;

    @Prop()
    medium: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    is_renewal: any; // mongoose.Schema.Types.Mixed;

    @Prop()
    source: string;

    @Prop()
    sub_source: string;

    @Prop()
    source_id: number;

    @Prop()
    sub_source_id: number;

    @Prop()
    policy_exp_before_90_days: number;

    @Prop()
    dealer_id: number;

    @Prop()
    gcdcode: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    dealer_type: any;

    @Prop()
    tenant_id?: mongoose.Schema.Types.Mixed;

    @Prop()
    userid: number;

    @Prop()
    broker_name: string;

    @Prop()
    tp_policy_start_date: mongoose.Schema.Types.Mixed;

    @Prop()
    tp_policy_end_date: mongoose.Schema.Types.Mixed;

    @Prop()
    od_policy_start_date: mongoose.Schema.Types.Mixed;

    @Prop()
    od_policy_end_date: mongoose.Schema.Types.Mixed;

    @Prop()
    tp_policy_insurer_id: mongoose.Schema.Types.Mixed;

    @Prop()
    filters: string;

    @Prop()
    bitly_url: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    pre_selectedAddons: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    proposal_detail: any;

    @Prop()
    stage?: number;

    @Prop()
    retry?: number;

    @Prop()
    eligibleForLMS?: boolean;

    @Prop()
    lms_response?: mongoose.Schema.Types.Mixed;

    @Prop()
    lmw_response?: mongoose.Schema.Types.Mixed;

    @Prop()
    pos_response?: mongoose.Schema.Types.Mixed;

    @Prop()
    pos_token?: string;

    @Prop()
    ulms_lead_id?: number;

    @Prop()
    stageError?: string;

    @Prop()
    status?: string;

    @Prop()
    errorMsg?: string;

    @Prop()
    policy_doc_link?: string;

    @Prop()
    masked_policy_doc_link?: string;

    @Prop()
    user_uuid?: string;

    @Prop()
    customer_gender?: string;

    @Prop()
    policy_medium?: string;

    @Prop()
    previous_online_itms_ticket_id?: number;

    @Prop()
    variant_id?: string;

    @Prop()
    renewal_policy_type?: string;

    @Prop()
    prev_policy_number: string;

    @Prop()
    insurerOfflineLink: string;

    @Prop()
    error_code: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    bitly_status?: any;

    @Prop()
    parsed_prev_ncb_percent?: number;

    @Prop({ type: [String] })
    addons?: string[];

    @Prop({
        type: String,
        enum: Object.values(Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS),
    })
    pyp_parsing_status?: string;

    @Prop({ type: Number })
    pyp_parsing_retry_count?: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    pyp_parsing_last_error?: any;

    @Prop()
    pyp_parsing_queued_at?: Date;

    @Prop()
    pyp_parsing_processing_at?: Date;

    @Prop()
    pyp_parsing_success_at?: Date;

    @Prop()
    pyp_parsing_failed_at?: Date;

    @Prop()
    push_lead_to_voicebot?: boolean;

    @Prop()
    isDealerMobileSameAsProposer?: boolean;

    @Prop()
    isDealerEmailSameAsProposer?: boolean;

    @Prop()
    b2bCustomerLink?: string;

    @Prop()
    isRbRequest?: number;
}

export const MotorLeadModel = SchemaFactory.createForClass(MotorLead);
