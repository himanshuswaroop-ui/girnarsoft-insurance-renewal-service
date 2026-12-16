import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Schema as MongooseSchema } from "mongoose";
import { Constants } from "src/config/constants/constants";

export type MotorPolicyDocumentSyncDocument = MotorPolicyDocumentSync & Document;

@Schema({ collection: "motor_policy_document_sync", timestamps: true })
export class MotorPolicyDocumentSync {
    @Prop({ required: true })
    lob: string;

    @Prop({ required: true })
    lmw_mongo_id: string;

    @Prop({ required: true })
    itms_ticket_id: number;

    @Prop({ required: true })
    doc_id: string;

    @Prop()
    eligibleForLMS?: boolean;

    @Prop({ type: MongooseSchema.Types.Mixed })
    previous_insurer_id?: string | number;

    @Prop()
    s3_link?: string;

    @Prop()
    s3_link_masked?: string;

    @Prop({ default: 0 })
    stage: number;

    @Prop({ default: 0 })
    retry: number;

    @Prop({ default: Constants.POLICY_DOCUMENT_SYNC_STATUS.IN_PROGRESS })
    status: string;

    @Prop()
    last_error?: string;
}

export const MotorPolicyDocumentSyncModel = SchemaFactory.createForClass(MotorPolicyDocumentSync);
MotorPolicyDocumentSyncModel.index({ lmw_mongo_id: 1 }, { unique: true } as any);
