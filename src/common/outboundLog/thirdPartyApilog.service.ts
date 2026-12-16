import { Inject, Injectable } from "@nestjs/common";
import { Request, Response } from "express";
import { ThirdPartyApiLog, ThirdPartyApiLogDocument, ThirdPartyApiLogModel } from "./thirdPartyApiLog.schema";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Model } from "mongoose";
import { InjectModel } from "@nestjs/mongoose";
import moment = require("moment-timezone");
@Injectable()
export class ThirdPartyApiLogService {
    constructor(
        @InjectModel(ThirdPartyApiLog.name) private thirdPartyApiLogModel: Model<ThirdPartyApiLogDocument>,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async createLog(
        apiName: string,
        method: string,
        url: string,
        headers: any,
        body: any,
        response: any,
        leadId: string,
        moduleName = "",
    ) {
        try {
            this.logger.info("In ThirdPartyApiLogService:createLog()...", { apiName });
            const apiLogData: any = {
                apiName,
                requestUrl: url,
                leadId,
                requestMethod: method,
                requestHeaders: headers,
                requestBody: body,
                requestTime: moment().toDate(),
                source: "",
                subSource: "",
                response: null,
                moduleName,
                timeTaken: 0,
                isSuccess: false,
            };
            const apiLogM = new this.thirdPartyApiLogModel(apiLogData);
            return apiLogM.save({});
        } catch (err) {
            this.logger.error("ThirdPartyApiLogService ~ createLog ~ err:", err);
            return Promise.resolve({});
        }
    }

    public async updateLog(id: any, params: Record<string, unknown>) {
        try {
            this.logger.info("In ThirdPartyApiLogService:updateLog()...", { id });
            await this.thirdPartyApiLogModel.findByIdAndUpdate(id, params);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("ThirdPartyApiLogService ~ updateLog ~ err:", err);
            return Promise.resolve(true);
        }
    }
}
