import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { HealthLead, HealthLeadDocument } from "../schema/healthLead.schema";
import { Model } from "mongoose";
import { IHealthLeadDoc } from "../interfaces/healthLead.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class HealthLeadRepository {
    constructor(@InjectModel(HealthLead.name) private healthLeadModel: Model<HealthLeadDocument>) {}

    async find<ConditionObj>(
        condition: ConditionObj,
        projection?: any,
        sortOptions?: any,
        skipValue?: number,
        limit?: number,
    ) {
        try {
            const healthLeads: any = this.healthLeadModel.find(condition, projection);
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
                ResponseFormatter.getFormattedError("HLR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async create(healthLead: IHealthLeadDoc) {
        try {
            const createdLead = await this.healthLeadModel.create(healthLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateById<UpdateObj>(id: string, value: UpdateObj, unsetValue: any = {}) {
        try {
            const updatedLead = this.healthLeadModel.findByIdAndUpdate(
                id,
                { $set: value, $unset: unsetValue },
                { new: true },
            );
            return Promise.resolve(updatedLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async findOne(condition: any) {
        try {
            const lead = this.healthLeadModel.findOne(condition).exec();
            return Promise.resolve(lead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateMany(where: any, update: any) {
        try {
            const updatedLeads = await this.healthLeadModel.updateMany(where, update);
            return updatedLeads;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async countDocuments(filters: any) {
        try {
            const count = await this.healthLeadModel.countDocuments(filters);
            return Promise.resolve(count);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async distinct(field: string, filters: any) {
        try {
            const distinctValues = await this.healthLeadModel.distinct(field, filters);
            return Promise.resolve(distinctValues);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async countDocsAggregate<MatchObj, GroupObj, ProjectionObj, SortObj>(
        match?: MatchObj,
        group?: GroupObj,
        projection?: ProjectionObj,
        sort?: SortObj,
    ) {
        try {
            const aggregateQueryArray = [];

            if (match) {
                aggregateQueryArray.push({
                    $match: match,
                });
            }
            if (group) {
                aggregateQueryArray.push({
                    $group: group,
                });
            }
            if (projection) {
                aggregateQueryArray.push({
                    $project: projection,
                });
            }
            if (sort) {
                aggregateQueryArray.push({
                    $sort: sort,
                });
            }
            const result = await this.healthLeadModel.aggregate(aggregateQueryArray).exec();
            return result;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR009", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async findWithOptions(query: any, projection: any, skip: number, limit: number) {
        try {
            const records = await this.healthLeadModel.find(query, projection).skip(skip).limit(limit).lean();
            return records;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, value: UpdateObj) {
        try {
            return await this.healthLeadModel.findOneAndUpdate(condition, { $set: value }, { new: true }).exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLR009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
