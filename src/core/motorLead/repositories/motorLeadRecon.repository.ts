import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MotorLeadRecon, MotorLeadReconDocument } from "../schema/motorLeadRecon.schema";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class MotorLeadReconRepository {
    constructor(
        @InjectModel(MotorLeadRecon.name)
        private motorLeadReconModel: Model<MotorLeadReconDocument>,
    ) {}

    async bulkWrite(operations: any[]) {
        try {
            if (!operations.length) {
                return Promise.resolve(null);
            }
            const result = await this.motorLeadReconModel.bulkWrite(operations, { ordered: false });
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLRR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    // atomically updates the first matching doc and returns it as it was before the update
    async claimOne<ConditionObj, UpdateObj>(condition: ConditionObj, update: UpdateObj, sortOptions?: any) {
        try {
            const doc = await this.motorLeadReconModel
                .findOneAndUpdate(condition, update, { new: false, sort: sortOptions })
                .lean()
                .exec();
            return Promise.resolve(doc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLRR004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateById<UpdateObj>(id: string, update: UpdateObj) {
        try {
            const result = await this.motorLeadReconModel.updateOne({ _id: id }, update);
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLRR003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
