import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { MotorLead, MotorLeadDocument } from "../schema/motorLead.schema";
import { Model } from "mongoose";
import { IMotorLeadDoc } from "../interfaces/motorLead.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";

@Injectable()
export class MotorLeadRepository {
    constructor(
        @InjectModel(MotorLead.name)
        private motorLeadModel: Model<MotorLeadDocument>,
    ) {}

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const lead = await this.motorLeadModel.findOne(condition).sort({ _id: -1 }).exec();
            return Promise.resolve(lead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }
    async create(data: IMotorLeadDoc) {
        try {
            const createdLead = await this.motorLeadModel.create(data);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateById<UpdateObj>(id: string, value: UpdateObj, unsetValue: any = {}) {
        try {
            const updatedLead = this.motorLeadModel.findByIdAndUpdate(
                id,
                { $set: value, $unset: unsetValue },
                { new: true },
            );
            return Promise.resolve(updatedLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj>(
        condition: ConditionObj,
        projection?: any,
        sortOptions?: any,
        skipValue?: number,
        limit?: number,
    ) {
        try {
            const motorLeads: any = this.motorLeadModel.find(condition, projection);

            if (sortOptions) {
                motorLeads.sort(sortOptions);
            }
            if (skipValue) {
                motorLeads.skip(skipValue);
            }
            if (limit) {
                motorLeads.limit(limit);
            }
            if (motorLeads) {
                return motorLeads;
            } else {
                throw new Error("Motor Leads not found");
            }
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async countDocuments(filters: any) {
        try {
            const count = await this.motorLeadModel.countDocuments(filters);
            return Promise.resolve(count);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async distinct(field: string, filters: any) {
        try {
            const distinctValues = await this.motorLeadModel.distinct(field, filters);
            return Promise.resolve(distinctValues);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async groupByCondition<ConditionObj, GroupByObj>(condition: ConditionObj, groupBy: GroupByObj) {
        try {
            const groupedLeads = await this.motorLeadModel.aggregate([{ $match: condition }, { $group: groupBy }]);
            return Promise.resolve(groupedLeads);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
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
            const result = await this.motorLeadModel.aggregate(aggregateQueryArray).exec();
            return result;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async findWithOptions(query: any, projection: any, skip: number, limit: number) {
        try {
            const records = await this.motorLeadModel.find(query, projection).skip(skip).limit(limit).lean();
            return records;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async aggregateQuery(aggregatePipelineStages: any[]) {
        try {
            const result = await this.motorLeadModel.aggregate(aggregatePipelineStages).exec();
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR010", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async claimForPypParsing(id: string, force: boolean, staleBefore: Date) {
        return this.updatePypParsing(
            {
                _id: id,
                status: Constants.LEAD_PUSH_STATUS.SUCCESS,
                push_lead_to_voicebot: true,
                itms_ticket_id: { $exists: true, $ne: null },
                policy_doc_link: { $exists: true, $nin: ["", null] },
                $or: this.getPypQueueableStatusConditions(force, staleBefore),
            },
            {
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.QUEUED,
                pyp_parsing_retry_count: 0,
                pyp_parsing_queued_at: new Date(),
            },
            {
                pyp_parsing_processing_at: "",
                pyp_parsing_success_at: "",
                pyp_parsing_failed_at: "",
                pyp_parsing_last_error: "",
            },
        );
    }

    async releasePypParsingClaim(id: string) {
        return this.updatePypParsing(
            {
                _id: id,
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.QUEUED,
            },
            {
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.UNPROCESSED,
            },
            { pyp_parsing_queued_at: "" },
        );
    }

    async claimQueuedPypParsing(id: string, itmsTicketId: number) {
        return this.updatePypParsing(
            {
                _id: id,
                itms_ticket_id: itmsTicketId,
                status: Constants.LEAD_PUSH_STATUS.SUCCESS,
                push_lead_to_voicebot: true,
                policy_doc_link: { $exists: true, $nin: ["", null] },
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.QUEUED,
            },
            {
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.IN_PROGRESS,
                pyp_parsing_processing_at: new Date(),
            },
        );
    }

    async updatePypParsing(
        condition: Record<string, any>,
        update: Record<string, any>,
        unset: Record<string, any> = {},
    ) {
        try {
            return await this.motorLeadModel
                .findOneAndUpdate(condition, { $set: update, $unset: unset }, { new: true })
                .lean()
                .exec();
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR011", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }

    getPypQueueableStatusConditions(force: boolean, staleBefore: Date): Record<string, any>[] {
        const conditions: Record<string, any>[] = [
            { pyp_parsing_status: { $exists: false } },
            { pyp_parsing_status: null },
            { pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.UNPROCESSED },
            {
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.QUEUED,
                pyp_parsing_queued_at: { $lte: staleBefore },
            },
            {
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.IN_PROGRESS,
                pyp_parsing_processing_at: { $lte: staleBefore },
            },
        ];

        if (force) {
            conditions.push({
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.FAILED,
            });
        }
        return conditions;
    }
    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, value: UpdateObj) {
        try {
            return await this.motorLeadModel.findOneAndUpdate(condition, { $set: value }, { new: true }).exec();
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLR011", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
