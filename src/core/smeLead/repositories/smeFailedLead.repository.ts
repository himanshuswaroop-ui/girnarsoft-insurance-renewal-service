import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ISMEFailedLeadDoc } from "../interfaces/smeFailedLead.interface";
import { SMEFailedLead, SMEFailedLeadDocument } from "../schema/smeFailedLead.schema";

@Injectable()
export class SMEFailedLeadRepository {
    constructor(@InjectModel(SMEFailedLead.name) private smeFailedLeadModel: Model<SMEFailedLeadDocument>) {}

    async find<ConditionObj>(
        condition: ConditionObj,
        projection?: any,
        sortOptions?: any,
        skipValue?: number,
        limit?: number,
    ) {
        try {
            const smeLeads: any = this.smeFailedLeadModel.find(condition, projection);
            if (sortOptions) {
                smeLeads.sort(sortOptions);
            }
            if (skipValue) {
                smeLeads.skip(skipValue);
            }
            if (limit) {
                smeLeads.limit(limit);
            }
            if (smeLeads) {
                return smeLeads;
            } else {
                throw new Error("SME Leads not found");
            }
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SFLR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async create(smeLead: ISMEFailedLeadDoc) {
        try {
            const createdLead = await this.smeFailedLeadModel.create(smeLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SFLR002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async insertOrUpdateDocument(itms_ticket_id: number, data: ISMEFailedLeadDoc) {
        try {
            const filter = { itms_ticket_id };
            const update = {
                $set: {
                    stage: data.stage,
                    retry: data.retry,
                    status: data.status,
                },
                $addToSet: { error: data.error },
            };
            const options = { upsert: true, new: true, setDefaultsOnInsert: true };

            const result = await this.smeFailedLeadModel.findOneAndUpdate(filter, update, options).exec();
            console.log(result);
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SFLR005", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, updateData: UpdateObj) {
        try {
            const updateStatus = await this.smeFailedLeadModel.updateMany(condition, { $set: updateData });
            return Promise.resolve(updateStatus);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SFLR003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async countDocuments<ConditionObj>(filters: ConditionObj) {
        try {
            const count = await this.smeFailedLeadModel.countDocuments(filters);
            return Promise.resolve(count);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SFLR004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }
}
