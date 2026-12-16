import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import {
    HealthRenewalTaggingSheetInfo,
    HealthRenewalTaggingSheetInfoDocument,
} from "../schema/healthRenewalTaggingSheetInfo.schema";

@Injectable()
export class HealthRenewalTaggingSheetInfoRepository {
    constructor(
        @InjectModel(HealthRenewalTaggingSheetInfo.name)
        private healthRenewalTaggingSheetInfoModel: Model<HealthRenewalTaggingSheetInfoDocument>,
    ) {}

    async createMany(docs: Partial<HealthRenewalTaggingSheetInfo>[]) {
        try {
            const created = await this.healthRenewalTaggingSheetInfoModel.insertMany(docs);
            return Promise.resolve(created);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTSI001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async findEligibleAndMarkInProgress(batchSize: number): Promise<any[]> {
        try {
            const eligible = await this.healthRenewalTaggingSheetInfoModel
                .find({
                    $or: [
                        { status: Constants.HEALTH_RENEWAL_TAGGING_STATUS.NEW },
                        {
                            status: Constants.HEALTH_RENEWAL_TAGGING_STATUS.FAILED,
                            retry: { $lt: 3 },
                        },
                    ],
                })
                .limit(batchSize)
                .lean()
                .exec();

            if (!eligible.length) return [];

            const ids = eligible.map((l: any) => l._id);
            await this.healthRenewalTaggingSheetInfoModel.updateMany(
                { _id: { $in: ids } },
                { $set: { status: Constants.HEALTH_RENEWAL_TAGGING_STATUS.IN_PROGRESS } },
            );

            return eligible;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTSI002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateById(id: Types.ObjectId | string, update: Partial<HealthRenewalTaggingSheetInfo> & { retry?: number }) {
        try {
            return await this.healthRenewalTaggingSheetInfoModel.findByIdAndUpdate(id, { $set: update }).lean().exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTSI003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async findByDocId(docId: string): Promise<any[]> {
        try {
            return await this.healthRenewalTaggingSheetInfoModel.find({ doc_id: docId }).lean().exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTSI004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
