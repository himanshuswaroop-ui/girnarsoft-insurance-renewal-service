import { Injectable } from "@nestjs/common";
import { RenewalNotice, RenewalNoticeDocument } from "../schema/renewalNoticeModule.schema";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { IAdditionalRnData } from "../interfaces/renewalNoticeModule.interface";

@Injectable()
export class RenewalNoticeRepository {
    constructor(
        @InjectModel(RenewalNotice.name)
        private renewalNoticeModel: Model<RenewalNoticeDocument>,
    ) {}
    async createMany(renewalNoticeData: IAdditionalRnData[]) {
        try {
            const createdLead = await this.renewalNoticeModel.insertMany(renewalNoticeData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const renewalNoticeData: any = this.renewalNoticeModel.find(condition, projection);
            if (options?.sortOptions) {
                renewalNoticeData.sort(options.sortOptions);
            }
            if (options?.skipValue) {
                renewalNoticeData.skip(options.skipValue);
            }
            if (options?.limit) {
                renewalNoticeData.limit(options.limit);
            }
            return renewalNoticeData.exec();
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async findWithOptions(query: any, projection: any, skip: number, limit: number) {
        try {
            const records = await this.renewalNoticeModel.find(query, projection).skip(skip).limit(limit).lean();
            return records;
        } catch (err) {
            console.error("RenewalNoticeRepository ~ findWithOptions ~ err:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const updatedDocument = await this.renewalNoticeModel.findByIdAndUpdate(id, updates, { new: true });
            return updatedDocument;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, updateObj: UpdateObj) {
        try {
            const updatedData = await this.renewalNoticeModel.updateMany(condition, updateObj);
            return updatedData;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async countDocs<ConditionObj>(condition: ConditionObj): Promise<number> {
        try {
            const noOfDocs = await this.renewalNoticeModel.countDocuments(condition);
            return noOfDocs;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, updateObj: UpdateObj) {
        try {
            const updatedData = await this.renewalNoticeModel.findOneAndUpdate(condition, updateObj);
            return updatedData;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async countDocsAggregate<MatchObj, GroupObj, ProjectionObj, SortObj>(
        match?: MatchObj,
        group?: GroupObj,
        projection?: ProjectionObj,
        sort?: SortObj,
    ) {
        try {
            const aggregateQueryArray = [];

            if (match) {
                aggregateQueryArray.push({
                    $match: match,
                });
            }
            if (group) {
                aggregateQueryArray.push({
                    $group: group,
                });
            }
            if (projection) {
                aggregateQueryArray.push({
                    $project: projection,
                });
            }
            if (sort) {
                aggregateQueryArray.push({
                    $sort: sort,
                });
            }

            const result = await this.renewalNoticeModel.aggregate(aggregateQueryArray).exec();
            return Promise.resolve(result);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
        }
    }

    async findOne<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
    ) {
        try {
            const renewalNoticeData = this.renewalNoticeModel.findOne(condition, projection);
            return renewalNoticeData;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR008", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
