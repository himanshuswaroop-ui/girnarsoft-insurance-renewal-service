import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { Document } from "mongoose";
import { Constants } from "src/config/constants/constants";

export enum MotorOfflineSyncStatusCode {
    SUCCESS = Constants.OFFLINE_SYNCING_STATUS_CODE.SUCCESS,
    FAILED = Constants.OFFLINE_SYNCING_STATUS_CODE.FAILED,
    IN_PROGRESS = Constants.OFFLINE_SYNCING_STATUS_CODE.IN_PROGRESS,
    UNPICKED = Constants.OFFLINE_SYNCING_STATUS_CODE.UNPICKED,
}

export type MotorOfflineDocument = MotorOfflineSync & Document;

@Schema({ collection: "motor_offline_syncing", timestamps: true })
export class MotorOfflineSync {
    @Prop()
    registration_number: string;
    @Prop()
    engine_number: string;
    @Prop()
    chasis_number: string;
    @Prop({ unique: true })
    itms_ticket_id: string;
    @Prop()
    previous_itms_ticket_id: string;
    @Prop()
    source: string;
    @Prop()
    sub_source: string;
    @Prop()
    retry: number;
    @Prop({ type: Number, enum: MotorOfflineSyncStatusCode })
    status: MotorOfflineSyncStatusCode;
    @Prop({ type: mongoose.Schema.Types.Mixed })
    lmw_response: any;
    @Prop()
    insurerId: number;
    @Prop()
    policy_medium: string;
}

export const MotorOfflineModel = SchemaFactory.createForClass(MotorOfflineSync);
