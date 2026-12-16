import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
    WhatsAppB2BCommunicationDocument,
    WhatsAppB2BCommunicationLead,
} from "../schema/whatsappb2b.communication.schema";
import { ICommunicationLeadData, IWhatsappB2BCommunicationData } from "../interfaces/communication.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class WhatsappB2BCommunicationRepository {
    constructor(
        @InjectModel(WhatsAppB2BCommunicationLead.name)
        private whatsappB2BCommunicationLeadModel: Model<WhatsAppB2BCommunicationDocument>,
    ) {}

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const commData: any = this.whatsappB2BCommunicationLeadModel.find(condition, projection);

            if (options?.sortOptions) {
                commData.sort(options.sortOptions);
            }
            if (options?.skipValue) {
                commData.skip(options.skipValue);
            }
            if (options?.limit) {
                commData.limit(options.limit);
            }

            return Promise.resolve(commData);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2BCWR001",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }
    async create(commLead: ICommunicationLeadData) {
        try {
            const createdLead = await this.whatsappB2BCommunicationLeadModel.create(commLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2BCWR002",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(err),
                ),
            );
        }
    }
    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const commData = await this.whatsappB2BCommunicationLeadModel.findByIdAndUpdate(id, updates, { new: true });
            if (!commData) {
                return Promise.reject("Data not found");
            }
            return Promise.resolve(commData);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2BCWR003",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async countDocsAggregate<MatchObj, GroupObj, ProjectionObj, SortObj>(
        match: MatchObj,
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

            const result = await this.whatsappB2BCommunicationLeadModel.aggregate(aggregateQueryArray).exec();
            return Promise.resolve(result);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2BCWR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    async createMany(whatsappB2BCommunicationData: IWhatsappB2BCommunicationData[]) {
        try {
            const createdLead = await this.whatsappB2BCommunicationLeadModel.insertMany(whatsappB2BCommunicationData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2BCWR005",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async updateMany(ids: any, updates: any) {
        try {
            const result = await this.whatsappB2BCommunicationLeadModel.updateMany({ _id: { $in: ids } }, updates);
            return Promise.resolve({ message: " data updated successfully" });
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2BCWR006",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }
    async updateManyCondition(condition: any, updates: any) {
        try {
            const result = await this.whatsappB2BCommunicationLeadModel.updateMany(condition, updates);
            return Promise.resolve({ message: " data updated successfully" });
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2BCWR007",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }
}
