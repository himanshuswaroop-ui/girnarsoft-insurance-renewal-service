import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import { Constants } from "src/config/constants/constants";

export type HealthPolicyDocumentSyncDocument = HealthPolicyDocumentSync & Document;

@Schema({ collection: "health_policy_document_sync", timestamps: true })
export class HealthPolicyDocumentSync {
    @Prop({ required: true })
    lob: string;

    @Prop({ required: true })
    lmw_mongo_id: string;

    @Prop({ required: true })
    itms_ticket_id: number;

    @Prop({ required: true })
    doc_id: string;

    @Prop()
    s3_link?: string;

    @Prop({ default: 0 })
    stage: number;

    @Prop({ default: 0 })
    retry: number;

    @Prop({ default: Constants.POLICY_DOCUMENT_SYNC_STATUS.IN_PROGRESS })
    status: string;

    @Prop()
    last_error?: string;
}

export const HealthPolicyDocumentSyncModel = SchemaFactory.createForClass(HealthPolicyDocumentSync);
HealthPolicyDocumentSyncModel.index({ lmw_mongo_id: 1 }, {
    unique: true,
} as any);
