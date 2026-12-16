import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import {
    LifePersistencyIntegration,
    LifePersistencyIntegrationDocument,
} from "../schema/lifePersistencyIntegration.schema";

@Injectable()
export class LifePersistencyIntegrationRepository {
    constructor(
        @InjectModel(LifePersistencyIntegration.name)
        private persistencyModel: Model<LifePersistencyIntegrationDocument>,
    ) {}

    async create(data: Partial<LifePersistencyIntegration>) {
        try {
            const created = await this.persistencyModel.create(data);
            return Promise.resolve(created);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async find(findCondition: any, projection: any = {}, options?: any) {
        try {
            const data: any = this.persistencyModel.find(findCondition, projection);
            if (options?.sortOptions) {
                data.sort(options.sortOptions);
            }
            if (options?.skipValue) {
                data.skip(options.skipValue);
            }
            if (options?.limit) {
                data.limit(options.limit);
            }
            return data.exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async update(findCondition: any, updateCondition: any) {
        try {
            return await this.persistencyModel.updateOne(findCondition, updateCondition).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async updateMany(findCondition: any, updateCondition: any) {
        try {
            return await this.persistencyModel.updateMany(findCondition, updateCondition).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async aggregate(pipeline: any[]) {
        try {
            return await this.persistencyModel.aggregate(pipeline).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
