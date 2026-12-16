import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { Document } from "mongoose";
import { Constants } from "src/config/constants/constants";

export enum HealthOfflineSyncStatusCode {
    SUCCESS = Constants.OFFLINE_SYNCING_STATUS_CODE.SUCCESS,
    FAILED = Constants.OFFLINE_SYNCING_STATUS_CODE.FAILED,
    IN_PROGRESS = Constants.OFFLINE_SYNCING_STATUS_CODE.IN_PROGRESS,
    UNPICKED = Constants.OFFLINE_SYNCING_STATUS_CODE.UNPICKED,
}

export type HealthOfflineDocument = HealthOfflineSync & Document;

@Schema({ collection: "health_offline_syncing", timestamps: true })
export class HealthOfflineSync {
    @Prop()
    previous_policy_number: string;
    @Prop({ required: true })
    itms_ticket_id: string;
    @Prop()
    previous_itms_ticket_id: string;
    @Prop()
    source: string;
    @Prop()
    sub_source: string;
    @Prop()
    retry: number;
    @Prop({ type: Number, enum: HealthOfflineSyncStatusCode })
    status: HealthOfflineSyncStatusCode;
    @Prop({ type: mongoose.Schema.Types.Mixed })
    lmw_response: any;
    @Prop()
    insurerId: number;
}

export const HealthOfflineModel = SchemaFactory.createForClass(HealthOfflineSync);
