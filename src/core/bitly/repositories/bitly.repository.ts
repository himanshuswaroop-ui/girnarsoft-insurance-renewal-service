import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { BitlyDocument, BitlyLink } from "../schema/bitly.schema";
import { Model } from "mongoose";
import { IBitlyData } from "../interfaces/bitly.interface";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
@Injectable()
export class BitlyRepository {
    constructor(@InjectModel(BitlyLink.name) private bitlyModel: Model<BitlyDocument>) {}
    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options: any,
    ) {
        try {
            const bitlyData: any = this.bitlyModel.find(condition, projection);
            if (options.sortOptions) {
                bitlyData.sort(options.sortOptions);
            }
            if (options.skipValue) {
                bitlyData.skip(options.skipValue);
            }
            if (options.limit) {
                bitlyData.limit(options.limit);
            }
            if (bitlyData) {
                return bitlyData;
            } else {
                throw new Error("Bitly Leads not found");
            }
        } catch (error) {
            return Promise.reject(error);
        }
    }
    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const bitlyData = await this.bitlyModel.findByIdAndUpdate(id, updates, { new: true });
            if (!bitlyData) {
                return Promise.reject("Bitly data not found");
            }
            return Promise.resolve(bitlyData);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLY002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async updateMany(ids: any, updates: any) {
        try {
            const result = await this.bitlyModel.updateMany({ _id: { $in: ids } }, updates);
            return Promise.resolve({ message: "Bitly data updated successfully" });
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLY003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async created(bitlyData: IBitlyData[]) {
        try {
            const createdLead = await this.bitlyModel.create(bitlyData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLY004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async countDocuments<ConditionObj>(filters: ConditionObj) {
        try {
            const count = await this.bitlyModel.countDocuments(filters);
            return Promise.resolve(count);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLY007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async insertOneRecord(bitlyDoc: IBitlyData) {
        try {
            const insertedRecord = await this.bitlyModel.create(bitlyDoc);
            console.log("BitlyRepository ~ insertOneRecord ~ insertedRecord:", insertedRecord);
            return insertedRecord;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLY008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
