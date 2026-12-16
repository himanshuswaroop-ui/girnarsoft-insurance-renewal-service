import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { CommunicationConfig, CommunicationConfigDocument } from "../schema/communicationConfig.schema";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class CommunicationConfigRepository {
    constructor(
        @InjectModel(CommunicationConfig.name) private communicationConfigModel: Model<CommunicationConfigDocument>,
    ) {}

    async find<ConditionObj>(condition: ConditionObj, options?: any) {
        try {
            const communicationConfigData = this.communicationConfigModel.find(condition);

            if (options?.sortOptions) {
                communicationConfigData.sort(options?.sortOptions);
            }
            if (options?.projection) {
                communicationConfigData.projection(options?.projection);
            }

            return Promise.resolve(communicationConfigData);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CCR001", MessageConstants.DB_QUERY_FAILED));
        }
    }

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const communicationConfig = await this.communicationConfigModel.findOne(condition);
            return communicationConfig;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CCR004", MessageConstants.DB_QUERY_FAILED));
        }
    }

    async findUpdate<ConditionObj>(configName: string, condition: ConditionObj) {
        try {
            const res = this.communicationConfigModel.updateOne({ config_name: configName }, condition);
            return Promise.resolve(res);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CCR002", MessageConstants.DB_QUERY_FAILED, err));
        }
    }

    async findDistinct(field: string) {
        try {
            const response = this.communicationConfigModel.distinct(field);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CCR003", MessageConstants.DB_QUERY_FAILED, err));
        }
    }
}
