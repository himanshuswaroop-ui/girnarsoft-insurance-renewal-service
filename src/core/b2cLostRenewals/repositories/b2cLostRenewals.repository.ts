import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { B2CLostRenewal, B2CLostRenewalDocument } from "../schema/b2cLostRenewals.schema";

@Injectable()
export class B2CLostRenewalsRepository {
    constructor(@InjectModel(B2CLostRenewal.name) private b2cLostRenewalModel: Model<B2CLostRenewalDocument>) {}
    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const b2cLostRenewalData: any = this.b2cLostRenewalModel.find(condition, projection);
            if (options?.sortOptions) {
                b2cLostRenewalData.sort(options.sortOptions);
            }
            if (options?.skipValue) {
                b2cLostRenewalData.skip(options.skipValue);
            }
            if (options?.limit) {
                b2cLostRenewalData.limit(options.limit);
            }
            return await b2cLostRenewalData.exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const b2cLostRenewalData = await this.b2cLostRenewalModel.findByIdAndUpdate(id, updates, { new: true });
            return Promise.resolve(b2cLostRenewalData);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async create(b2cLostRenewalData) {
        try {
            const createdLeads = await this.b2cLostRenewalModel.insertMany(b2cLostRenewalData);
            return Promise.resolve(createdLeads);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async updateMany<UpdateObj extends { filter: any; update: any }>(records: UpdateObj[]) {
        try {
            const operations = records.map((record) => ({
                updateOne: {
                    filter: record.filter,
                    update: record.update,
                },
            }));

            return await this.b2cLostRenewalModel.bulkWrite(operations);
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
