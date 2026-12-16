import { Inject, Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Request, Response } from "express";
import { ApiLog, ApiLogDocument } from "./apiLog.schema";
import { ApiLogDto } from "./apiLog.dto";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";

@Injectable()
export class ApiLogService {
    constructor(
        @InjectModel(ApiLog.name) private apiLogModel: Model<ApiLogDocument>,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async create(apiLogData: ApiLogDto) {
        try {
            this.logger.info("In ApiLogService createLog...");
            const apiLog = new this.apiLogModel(apiLogData);
            return apiLog.save();
        } catch (err) {
            this.logger.error("ApiLogService ~ create ~ err:", err);
            return Promise.resolve({});
        }
    }

    public async updateApiLog(req: Request, id: any, params: any) {
        try {
            const updatedLog: any = await this.apiLogModel.findByIdAndUpdate(id, params);
            return updatedLog;
        } catch (err) {
            this.logger.error("ApiLogService ~ updateApiLog ~ err:", err);
            return Promise.resolve(true);
        }
    }
}
