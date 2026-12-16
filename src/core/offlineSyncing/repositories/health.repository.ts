import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { HealthOfflineDocument, HealthOfflineSync } from "../schema/health.schema";
import { Model } from "mongoose";
import { IHealthOfflineData } from "../interfaces/health.interface";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
@Injectable()
export class HealthOfflineSyncRepository {
    constructor(@InjectModel(HealthOfflineSync.name) private healthOfflineModel: Model<HealthOfflineDocument>) {}

    async createLead(healthOfflineData: IHealthOfflineData) {
        try {
            const createdLead = await this.healthOfflineModel.create(healthOfflineData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj>(condition: ConditionObj) {
        try {
            const response = await this.healthOfflineModel.findOne(condition);
            return Promise.resolve(response);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateById<UpdateObj>(id: string, value: UpdateObj) {
        try {
            const updatedLead = this.healthOfflineModel.findByIdAndUpdate(id, { $set: value }, { new: true });
            return Promise.resolve(updatedLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async findMany<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options: any,
    ) {
        try {
            const offlineSyncLeads = this.healthOfflineModel.find(condition, projection);
            if (options.sortOptions) {
                offlineSyncLeads.sort(options.sortOptions);
            }
            if (options.skipValue) {
                offlineSyncLeads.skip(options.skipValue);
            }
            if (options.limit) {
                offlineSyncLeads.limit(options.limit);
            }
            return offlineSyncLeads;
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, updateObj: UpdateObj) {
        try {
            const updatedData = await this.healthOfflineModel.updateMany(condition, updateObj);
            return updatedData;
        } catch (err) {
            return Promise.reject(err);
        }
    }
}
