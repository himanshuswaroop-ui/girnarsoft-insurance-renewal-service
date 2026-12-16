import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { RenewBuyHealthLeadAudit, RenewBuyHealthLeadAuditDocument } from "../schema/renewBuyHealthLeadAudit.schema";

@Injectable()
export class RenewBuyHealthLeadAuditRepository {
    constructor(
        @InjectModel(RenewBuyHealthLeadAudit.name)
        private renewBuyHealthLeadAuditModel: Model<RenewBuyHealthLeadAuditDocument>,
    ) {}

    async upsert<ConditionObj, UpdateObj>(condition: ConditionObj, value: UpdateObj) {
        try {
            const audit = await this.renewBuyHealthLeadAuditModel
                .findOneAndUpdate(condition, { $set: value }, { upsert: true, new: true })
                .exec();
            return Promise.resolve(audit);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RBHLAR001",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async find<ConditionObj>(
        condition: ConditionObj,
        projection?: any,
        sortOptions?: any,
        skipValue?: number,
        limit?: number,
    ) {
        try {
            const audits: any = this.renewBuyHealthLeadAuditModel.find(condition, projection);

            if (sortOptions) {
                audits.sort(sortOptions);
            }
            if (skipValue) {
                audits.skip(skipValue);
            }
            if (limit) {
                audits.limit(limit);
            }

            return audits;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RBHLAR002",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async countDocuments(filters: any) {
        try {
            const count = await this.renewBuyHealthLeadAuditModel.countDocuments(filters);
            return Promise.resolve(count);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RBHLAR003",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async aggregateQuery(aggregatePipelineStages: any[]) {
        try {
            const result = await this.renewBuyHealthLeadAuditModel.aggregate(aggregatePipelineStages).exec();
            return Promise.resolve(result);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RBHLAR004",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }
}
