import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Mixed } from "mongoose";
import * as mongoose from "mongoose";
import { IConfig } from "../interfaces/IConfig";

export type ConfigDocument = Config & Document;

@Schema({ collection: "config", timestamps: true })
export class Config implements IConfig {
    @Prop()
    config_name: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    config_value: Mixed;

    @Prop()
    status: number;

    @Prop()
    productType?: string;
}

export const ConfigModel = SchemaFactory.createForClass(Config);
