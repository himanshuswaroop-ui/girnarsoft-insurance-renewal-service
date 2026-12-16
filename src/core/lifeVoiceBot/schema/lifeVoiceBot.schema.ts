import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";
import { Constants } from "src/config/constants/constants";

export type LifeVoiceBotDocument = LifeVoiceBot & Document;

@Schema({ collection: "life_voice_bot", timestamps: true, strict: false })
export class LifeVoiceBot {
    @Prop({ type: String })
    mobile_encrypted?: string;

    @Prop({ type: String })
    policy_number?: string;

    @Prop({ type: Number })
    itms_ticket_id?: number;

    @Prop({ type: String })
    customer_name?: string;

    @Prop({ type: String })
    email_encrypted?: string;

    @Prop({ type: String })
    policy_start_date?: string;

    @Prop({ type: String })
    policy_end_date?: string;

    @Prop({ type: Number })
    premium_payment_term?: number;

    @Prop({ type: String })
    policy_status?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    ecs_status?: any;

    @Prop({ type: String })
    plan_type?: string;

    @Prop({ type: String })
    insurer_name?: string;

    @Prop({ type: Number })
    insurer_id?: number;

    @Prop({ type: String })
    plan_name?: string;

    @Prop({ type: String })
    sub_plan_name?: string;

    @Prop({ type: String })
    premium_frequency?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    sum_assured?: any;

    @Prop({ type: String })
    payment_till_date?: string;

    @Prop({ type: String })
    payment_start_date?: string;

    @Prop({ type: String })
    payment_end_date?: string;

    @Prop({ type: String })
    collected_amount?: string;

    @Prop({ type: Number })
    is_rb_request?: number;

    @Prop({ required: true, default: Constants.LIFE_VOICE_BOT_STATUS.NEW })
    status: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    voicebot_request?: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    voicebot_response?: any;

    @Prop({ type: String })
    call_id?: string;

    @Prop({ type: Date })
    pushed_at?: Date;

    @Prop({ type: String })
    closed_reason?: string;

    @Prop({ type: Date })
    closed_at?: Date;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    ptd_movement_check?: any;

    @Prop()
    error?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    payload?: any;
}

export const LifeVoiceBotModel = SchemaFactory.createForClass(LifeVoiceBot);
