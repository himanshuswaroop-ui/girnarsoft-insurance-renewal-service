import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { HealthFailedLead, HealthFailedLeadDocument } from "../schema/healthFailedLead.schema";
import { Model } from "mongoose";
import { IHealthFailedLeadDoc } from "../interfaces/healthFailedLead.interface";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";

@Injectable()
export class HealthFailedLeadRepository {
    constructor(@InjectModel(HealthFailedLead.name) private healthFailedLeadModel: Model<HealthFailedLeadDocument>) {}

    async find<ConditionObj>(
        condition: ConditionObj,
        projection?: any,
        sortOptions?: any,
        skipValue?: number,
        limit?: number,
    ) {
        try {
            const healthLeads: any = this.healthFailedLeadModel.find(condition, projection);
            if (sortOptions) {
                healthLeads.sort(sortOptions);
            }
            if (skipValue) {
                healthLeads.skip(skipValue);
            }
            if (limit) {
                healthLeads.limit(limit);
            }
            if (healthLeads) {
                return healthLeads;
            } else {
                throw new Error("Health Leads not found");
            }
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HFLR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async create(healthLead: IHealthFailedLeadDoc) {
        try {
            const createdLead = await this.healthFailedLeadModel.create(healthLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HFLR002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, updateData: UpdateObj) {
        try {
            const updateStatus = await this.healthFailedLeadModel.updateMany(condition, { $set: updateData });
            return Promise.resolve(updateStatus);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HFLR003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async countDocuments<ConditionObj>(filters: ConditionObj) {
        try {
            const count = await this.healthFailedLeadModel.countDocuments(filters);
            return Promise.resolve(count);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HFLR004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }

    async insertOrUpdateDocument(itms_ticket_id: number, data: IHealthFailedLeadDoc) {
        try {
            const filter = { itms_ticket_id };
            const update = {
                $set: {
                    stage: data.stage,
                    retry: data.retry,
                    status: data.status,
                },
                $addToSet: { error: data.error },
            };
            const options = { upsert: true, new: true, setDefaultsOnInsert: true };

            const result = await this.healthFailedLeadModel.findOneAndUpdate(filter, update, options).exec();
            console.log(result);
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HFLR005", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
