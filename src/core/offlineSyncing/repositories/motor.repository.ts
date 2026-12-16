import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { MotorOfflineDocument, MotorOfflineSync } from "../schema/motor.schema";
import { Model } from "mongoose";
import { IMotorOfflineData } from "../interfaces/motor.interface";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
@Injectable()
export class MotorOfflineSyncRepository {
    constructor(@InjectModel(MotorOfflineSync.name) private motorOfflineModel: Model<MotorOfflineDocument>) {}

    async createLead(motorOfflineData: IMotorOfflineData) {
        try {
            const createdLead = await this.motorOfflineModel.create(motorOfflineData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOSR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj>(condition: ConditionObj) {
        try {
            const response = await this.motorOfflineModel.findOne(condition);
            return Promise.resolve(response);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOSR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateById<UpdateObj>(id: string, value: UpdateObj) {
        try {
            const updatedLead = this.motorOfflineModel.findByIdAndUpdate(id, { $set: value }, { new: true });
            return Promise.resolve(updatedLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOSR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async findMany<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options: any,
    ) {
        try {
            const offlineSyncLeads = this.motorOfflineModel.find(condition, projection);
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
            const updatedData = await this.motorOfflineModel.updateMany(condition, updateObj);
            return updatedData;
        } catch (err) {
            return Promise.reject(err);
        }
    }
}
