import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { RenewalNoticeSheet } from "../schema/renewalNoticeSheetUploader.schema";
import { IRnSheetRowData } from "../interfaces/renewalNoticeModule.interface";

@Injectable()
export class RenewalNoticeSheetUploaderRepository {
    constructor(
        @InjectModel(RenewalNoticeSheet.name)
        private renewalNoticeSheetModel: Model<RenewalNoticeSheet>,
    ) {}

    async find<ConditionObj>(renewalNoticeRowData: ConditionObj, options: any) {
        try {
            const leads = this.renewalNoticeSheetModel.find(renewalNoticeRowData);
            if (options.limit) {
                leads.limit(options.limit);
            }
            return Promise.resolve(leads);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async createMany(renewalNoticeRowData: IRnSheetRowData[]) {
        try {
            const createdLead = await this.renewalNoticeSheetModel.insertMany(renewalNoticeRowData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateById<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const sheetData = await this.renewalNoticeSheetModel.findByIdAndUpdate(id, updates);
            return Promise.resolve(sheetData);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, updateObj: UpdateObj) {
        try {
            const updatedData = await this.renewalNoticeSheetModel.updateMany(condition, updateObj);
            return updatedData;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, updateObj: UpdateObj) {
        try {
            const updatedData = await this.renewalNoticeSheetModel.updateOne(condition, updateObj);
            return updatedData;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async countDocsAggregate<MatchObj, GroupObj, ProjectionObj, SortObj>(
        match?: MatchObj,
        group?: GroupObj,
        projection?: ProjectionObj,
        sort?: SortObj,
        skip?: number,
        limit?: number,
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
            if (typeof skip === "number") {
                aggregateQueryArray.push({ $skip: skip });
            }

            if (typeof limit === "number") {
                aggregateQueryArray.push({ $limit: limit });
            }

            const result = await this.renewalNoticeSheetModel.aggregate(aggregateQueryArray).exec();
            return Promise.resolve(result);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
        }
    }
    async countDocs<ConditionObj>(condition: ConditionObj): Promise<number> {
        try {
            const noOfDocs = await this.renewalNoticeSheetModel.countDocuments(condition);
            return noOfDocs;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async findWithOptions(query: any, projection: any, skip: number, limit: number) {
        try {
            const records = await this.renewalNoticeSheetModel.find(query, projection).skip(skip).limit(limit).lean();
            return records;
        } catch (err) {
            console.error("RenewalNoticeRepository ~ findWithOptions ~ err:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNR007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
