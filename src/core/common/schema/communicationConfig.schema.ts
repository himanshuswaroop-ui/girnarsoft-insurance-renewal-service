import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as mongoose from "mongoose";
import { ICommunicationConfig } from "../interfaces/IConfig";

export type CommunicationConfigDocument = CommunicationConfig & Document;

@Schema({ collection: "communication_config", timestamps: true })
export class CommunicationConfig implements ICommunicationConfig {
    @Prop()
    config_name: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    config_value: any;

    @Prop()
    communication_medium: number;

    @Prop()
    product_type?: string;

    @Prop()
    status: number;

    @Prop()
    frequency?: number;

    @Prop()
    business_source?: string;
}

export const CommunicationConfigModel = SchemaFactory.createForClass(CommunicationConfig);
