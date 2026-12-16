import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { BitlyCountReport } from "../schema/bitlyCountReport.schema";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class BitlyCountReportRepository {
    constructor(
        @InjectModel(BitlyCountReport.name)
        private bitlyCountReportModel: Model<BitlyCountReport>,
    ) {}

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const bitlyData: any = this.bitlyCountReportModel.find(condition, projection);
            if (options?.sortOptions) {
                bitlyData.sort(options.sortOptions);
            }
            if (options?.skipValue) {
                bitlyData.skip(options.skipValue);
            }
            if (options?.limit) {
                bitlyData.limit(options.limit);
            }
            return bitlyData;
        } catch (error) {
            return Promise.reject(error);
        }
    }
    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const bitlyData = await this.bitlyCountReportModel.findByIdAndUpdate(id, updates, { new: true });
            return bitlyData;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLY002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async create(bitlyData) {
        try {
            const createdLead = await this.bitlyCountReportModel.insertMany(bitlyData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLY004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
