import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Date, Document, Mixed } from "mongoose";
import * as mongoose from "mongoose";

export type ApiLogDocument = ApiLog & Document;

@Schema({ collection: "api_log", timestamps: true })
export class ApiLog {
    @Prop({ index: true })
    apiName: string;

    @Prop()
    requestUrl: string;

    @Prop()
    requestMethod: string;

    @Prop()
    requestProduct: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    requestHeaders: Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    responseHeaders: Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    getRequestParams: Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    postRequestParams: Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    response: Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    requestTime: Date;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    responseTime: Date;

    @Prop()
    timeTaken: number;

    @Prop()
    isSuccess: boolean;

    @Prop()
    ip: string;

    @Prop()
    source: string;

    @Prop()
    subSource: string;

    @Prop()
    statusCode: string;
}

export const ApiLogModel = SchemaFactory.createForClass(ApiLog);
