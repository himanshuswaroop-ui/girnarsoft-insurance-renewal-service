import { IncomingHttpHeaders } from "http";
import * as mongoose from "mongoose";

export interface ApiLogDto {
    apiName: string;
    requestUrl: string;
    requestMethod: string;
    requestProduct: string;
    requestHeaders: IncomingHttpHeaders;
    getRequestParams: mongoose.Schema.Types.Mixed;
    postRequestParams: mongoose.Schema.Types.Mixed;
    response?: mongoose.Schema.Types.Mixed;
    source: string;
    subSource: string;
    requestTime: Date;
    responseTime?: Date;
    timeTaken: number;
    isSuccess: boolean;
    ip: string;
}
