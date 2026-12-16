import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { RenewBuyMotorLeadAudit, RenewBuyMotorLeadAuditDocument } from "../schema/renewBuyMotorLeadAudit.schema";

@Injectable()
export class RenewBuyMotorLeadAuditRepository {
    constructor(
        @InjectModel(RenewBuyMotorLeadAudit.name)
        private renewBuyMotorLeadAuditModel: Model<RenewBuyMotorLeadAuditDocument>,
    ) {}

    async upsert<ConditionObj, UpdateObj>(condition: ConditionObj, value: UpdateObj) {
        try {
            const audit = await this.renewBuyMotorLeadAuditModel
                .findOneAndUpdate(condition, { $set: value }, { upsert: true, new: true })
                .exec();
            return Promise.resolve(audit);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RBMLAR001",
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
            const audits: any = this.renewBuyMotorLeadAuditModel.find(condition, projection);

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
                    "RBMLAR002",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async countDocuments(filters: any) {
        try {
            const count = await this.renewBuyMotorLeadAuditModel.countDocuments(filters);
            return Promise.resolve(count);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RBMLAR003",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async aggregateQuery(aggregatePipelineStages: any[]) {
        try {
            const result = await this.renewBuyMotorLeadAuditModel.aggregate(aggregatePipelineStages).exec();
            return Promise.resolve(result);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RBMLAR004",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }
}
