import { Injectable } from "@nestjs/common";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { MotorLeadCountDocument } from "../schema/motorLeadCounts.schema";
import { InjectModel } from "@nestjs/mongoose";

@Injectable()
export class MotorLeadCountRepository {
    constructor(
        @InjectModel("MotorLeadCount")
        private motorLeadCountDocument: Model<MotorLeadCountDocument>,
    ) {}

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const lead = this.motorLeadCountDocument.findOne(condition).exec();
            return Promise.resolve(lead);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLCR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async find<ConditionObj>(condition: ConditionObj) {
        try {
            const leads = this.motorLeadCountDocument.find(condition).exec();
            return Promise.resolve(leads);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLCR002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateOne<ConditionObj, UpdateObj, UpsertObj>(filter: ConditionObj, update: UpdateObj, upsert: UpsertObj) {
        try {
            const createdLead = await this.motorLeadCountDocument.updateOne(filter, update, upsert);
            return Promise.resolve(createdLead);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLCR003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }
}
