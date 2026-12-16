import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";
import * as mongoose from "mongoose";
import { Constants } from "src/config/constants/constants";

export type LifePersistencyIntegrationDocument = LifePersistencyIntegration & Document;

@Schema({ collection: "life_persistency_integration", timestamps: true })
export class LifePersistencyIntegration {
    @Prop({ type: Types.ObjectId, default: () => new Types.ObjectId() })
    _id: Types.ObjectId;

    @Prop({ required: true })
    policy_number: string;

    @Prop({ required: true })
    parent_ticket_id: number;

    @Prop()
    insurer_id?: number;

    @Prop()
    insurer_name?: string;

    @Prop({ required: true, default: Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.NEW })
    status: number;

    @Prop({ required: true, default: 0 })
    retry: number;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    brokerage_response?: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    master_uploader_response?: any;

    @Prop()
    error?: string;
}
export const LifePersistencyIntegrationModel = SchemaFactory.createForClass(LifePersistencyIntegration);
