import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { LeadPushReport, LeadPushReportDocument } from "../schema/leadPushReport.schema";

@Injectable()
export class LeadPushReportRepository {
    constructor(
        @InjectModel(LeadPushReport.name)
        private LeadPushReportModel: Model<LeadPushReportDocument>,
    ) {}

    async createMany(data: any) {
        try {
            const createdLead = await this.LeadPushReportModel.insertMany(data);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPRR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const data: any = this.LeadPushReportModel.find(condition, projection);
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
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPRR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const updatedDocument = await this.LeadPushReportModel.findByIdAndUpdate(
                id,
                { $set: updates },
                { new: true },
            );
            return updatedDocument;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPRR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, updateObj: UpdateObj) {
        try {
            const updatedData = await this.LeadPushReportModel.findOneAndUpdate(condition, updateObj);
            return updatedData;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPRR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async findOne<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
    ) {
        try {
            const data = this.LeadPushReportModel.findOne(condition, projection);
            return data;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPRR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async findWithOptions(query: any, projection: any) {
        try {
            const records = await this.LeadPushReportModel.find(query, projection).lean();
            return records;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPR006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
