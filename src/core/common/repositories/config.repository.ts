import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Config, ConfigDocument } from "../schema/config.schema";
import { Model } from "mongoose";

@Injectable()
export class ConfigRepository {
    constructor(@InjectModel(Config.name) private configModel: Model<ConfigDocument>) {}

    async find<ConditionObj>(condition: ConditionObj) {
        try {
            condition = { ...condition, status: 1 };
            const configData = this.configModel.find(condition);
            if (configData) {
                return Promise.resolve(configData);
            } else {
                return Promise.resolve([]);
            }
        } catch (err) {
            return Promise.reject(err);
        }
    }

    /**
     * Writes a config doc by name, creating it when absent. findUpdate cannot be used for that:
     * it is a plain updateOne, so a missing doc is silently a no-op. status is set to 1 so the
     * doc is visible to find(), which filters on it.
     */
    async upsertByName(configName: string, configValue: any, productType = "") {
        try {
            const res = await this.configModel.updateOne(
                { config_name: configName },
                { $set: { config_value: configValue, status: 1, productType } },
                { upsert: true },
            );
            return Promise.resolve(res);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    async findUpdate<ConditionObj>(configName: string, condition: ConditionObj) {
        try {
            const res = this.configModel.updateOne({ config_name: configName }, condition);
            return Promise.resolve(res);
        } catch (err) {
            return Promise.reject(err);
        }
    }
}
