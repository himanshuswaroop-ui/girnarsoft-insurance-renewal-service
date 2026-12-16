import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
    CommunicationsWhatsappLead,
    CommunicationsWhatsappLeadDocument,
} from "../schema/communication.whatsapp.schema";
import { ICommunicationLeadData } from "../interfaces/communication.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class CommunicationsWhatsappRepository {
    constructor(
        @InjectModel(CommunicationsWhatsappLead.name)
        private communicationsWhatsAppLeadModel: Model<CommunicationsWhatsappLeadDocument>,
    ) {}

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const commData: any = this.communicationsWhatsAppLeadModel.find(condition, projection);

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
                ResponseFormatter.getFormattedError("CWR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }

    async create(commLead: ICommunicationLeadData) {
        try {
            const createdLead = await this.communicationsWhatsAppLeadModel.create(commLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CWR002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const commData = await this.communicationsWhatsAppLeadModel.findByIdAndUpdate(id, updates, { new: true });
            if (!commData) {
                return Promise.reject("Data not found");
            }
            return Promise.resolve(commData);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CWR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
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

            const result = await this.communicationsWhatsAppLeadModel.aggregate(aggregateQueryArray).exec();
            return Promise.resolve(result);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CWR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async aggregateQuery(aggregatePipelineStages: any[]) {
        try {
            const result = await this.communicationsWhatsAppLeadModel.aggregate(aggregatePipelineStages).exec();
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CSR005", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
