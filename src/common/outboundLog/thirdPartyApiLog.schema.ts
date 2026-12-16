import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Date, Document, Mixed } from "mongoose";
import * as mongoose from "mongoose";

export type ThirdPartyApiLogDocument = ThirdPartyApiLog & Document;

@Schema({ collection: "third_party_api_log", timestamps: true })
export class ThirdPartyApiLog {
    @Prop({ index: true })
    apiName: string;

    @Prop()
    requestUrl: string;

    @Prop()
    requestMethod: string;

    @Prop({ index: true })
    leadId: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    requestHeaders: Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    requestBody: Mixed;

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
    source: string;

    @Prop()
    subSource: string;

    @Prop()
    statusCode: string;

    @Prop()
    moduleName: string;
}

export const ThirdPartyApiLogModel = SchemaFactory.createForClass(ThirdPartyApiLog);
