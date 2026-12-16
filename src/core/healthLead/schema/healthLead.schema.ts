import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";
import { Constants } from "src/config/constants/constants";

export type HealthLeadDocument = HealthLead & Document;

@Schema({ collection: "health_leads", timestamps: true })
export class HealthLead {
    @Prop()
    itms_ticket_id: number;

    @Prop()
    lmw_mongo_id: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    lmw_response: any;

    @Prop()
    lms_lead_id: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    lms_response: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    previous_policy_details: any;

    @Prop()
    stage: number;

    @Prop()
    retry: number;

    @Prop()
    visit_id: string;

    @Prop()
    account_uuid: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    creationData: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    member_details: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    visit_details: any; // Define this type as per requirement

    @Prop({ type: mongoose.Schema.Types.Mixed })
    selected_quotes: any;

    @Prop()
    questions: string;

    @Prop()
    question_answer: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    nominee_details: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    proposer_details: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    payment: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    policy_details: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    communication_details: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    order: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    masterData: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    stageError: any;

    @Prop()
    errorMsg: string;

    @Prop()
    status: string;

    @Prop()
    renewal_doc_url_present: boolean;

    @Prop()
    renewal_doc_url: string;

    @Prop()
    insurerOfflineLink: string;

    @Prop()
    error_code: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    bitly_status?: any;

    @Prop()
    bitly_url?: string;

    @Prop()
    isB2CLead?: boolean;

    @Prop()
    push_lead_to_voicebot?: boolean;

    @Prop()
    isDealerMobileSameAsProposer?: boolean;

    @Prop()
    isDealerEmailSameAsProposer?: boolean;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    dealerInfo: any;

    @Prop()
    renewal_lms_id?: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    renewal_lms_response?: any;

    @Prop({ type: String, enum: Constants.businessSource })
    business_source?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    rn_parsed_premium?: any;

    @Prop()
    isRbRequest?: number;
}

export const HealthLeadModel = SchemaFactory.createForClass(HealthLead);
