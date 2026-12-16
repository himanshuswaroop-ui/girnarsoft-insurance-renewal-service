import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { HealthPlanFeaturesDocument, HealthPlanFeatures } from "../schema/healthPlanFeatures.schema";
import { IHealthPlanFeaturesData } from "../interfaces/healthPlanFeatures.interface";

@Injectable()
export class HealthPlanFeaturesRepository {
    constructor(
        @InjectModel(HealthPlanFeatures.name) private healthPlanFeaturesModel: Model<HealthPlanFeaturesDocument>,
    ) {}

    async createMany(healthPlanFeaturesData: IHealthPlanFeaturesData[]) {
        try {
            const createdFeatures = await this.healthPlanFeaturesModel.insertMany(healthPlanFeaturesData);
            return Promise.resolve(createdFeatures);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HPF001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async findOne<QueryObj>(query: QueryObj, projection: any) {
        try {
            const doc = await this.healthPlanFeaturesModel.findOne(query, projection).sort({ _id: -1 });
            return Promise.resolve(doc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HPF002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
