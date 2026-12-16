import { Inject, Injectable } from "@nestjs/common";
import { QueueLog, QueueLogDocument } from "./queueLog.schema";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Model } from "mongoose";
import { InjectModel } from "@nestjs/mongoose";
import moment = require("moment-timezone");
import { Constants } from "src/config/constants/constants";
@Injectable()
export class QueueLogService {
    constructor(
        @InjectModel(QueueLog.name) private queueLogModel: Model<QueueLogDocument>,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async createLog(status: string, data: any, queue_name: string) {
        this.logger.info("In QueueLogService:createLog()...", { queue_name });
        if (Constants.DISABLE_QUEUE_LOGGING) {
            return Promise.resolve({});
        }
        try {
            const queueLogData: any = {
                status: status || "na",
                queue_name: queue_name || "",
                data,
                created: moment().toDate(),
            };
            const queueLogM = new this.queueLogModel(queueLogData);
            const queueLog: any = queueLogM.save();
            return Promise.resolve(queueLog);
        } catch (err) {
            this.logger.error("QueueLogService ~ createLog ~ err:", err);
            return Promise.resolve({});
        }
    }

    public async updateLog(id: any, params: Record<string, unknown>, options: any) {
        try {
            this.logger.info("In QueueLogService:updateLog()...");
            if (options && options.logging === false) {
                return Promise.resolve({});
            }
            await this.queueLogModel.findByIdAndUpdate(id, params);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("QueueLogService ~ updateLog ~ err:", err);
            return Promise.resolve(true);
        }
    }
}
