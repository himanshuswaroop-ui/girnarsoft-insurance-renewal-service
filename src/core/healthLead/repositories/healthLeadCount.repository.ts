import { Injectable } from "@nestjs/common";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { HealthLeadCountDocument } from "../schema/healthLeadCounts.schema";
import { InjectModel } from "@nestjs/mongoose";

@Injectable()
export class HealthLeadCountRepository {
    constructor(
        @InjectModel("HealthLeadCount")
        private healthLeadCountDocument: Model<HealthLeadCountDocument>,
    ) {}

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const lead = this.healthLeadCountDocument.findOne(condition).exec();
            return Promise.resolve(lead);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLCR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async find<ConditionObj>(condition: ConditionObj) {
        try {
            const leads = this.healthLeadCountDocument.find(condition).exec();
            return Promise.resolve(leads);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLCR002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateOne<ConditionObj, UpdateObj, UpsertObj>(filter: ConditionObj, update: UpdateObj, upsert: UpsertObj) {
        try {
            const createdLead = await this.healthLeadCountDocument.updateOne(filter, update, upsert);
            return Promise.resolve(createdLead);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLCR003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }
}
