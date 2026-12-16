import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { Document } from "mongoose";

export type VoiceBotCohortDocument = VoiceBotCohort & Document;

@Schema({ collection: "voicebot_cohorts", timestamps: true })
export class VoiceBotCohort {
    @Prop({ type: String, required: true, enum: ["health", "motor"] })
    product: string;

    @Prop({ type: Number, required: true })
    request_id: number;

    @Prop({ type: String })
    doc_id: string;

    @Prop({ type: String })
    uploaded_by: string;

    @Prop({ type: Number, default: Constants.VOICEBOT_CONSTANTS.COHORT_STATUS.UNPROCESSED })
    status: number;

    @Prop({ type: Number, default: 0 })
    retry_count: number;

    @Prop({ type: String, default: "" })
    message: string;
}

export const VoiceBotCohortModel = SchemaFactory.createForClass(VoiceBotCohort);
