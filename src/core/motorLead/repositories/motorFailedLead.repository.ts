import { InjectModel } from "@nestjs/mongoose";
import { MotorFailedLead, MotorFailedLeadDocument } from "../schema/motorFailedLead.schema";
import { Model } from "mongoose";
import { IMotorFailedLeadDoc } from "../interfaces/motorLead.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

export class MotorFailedLeadRepository {
    constructor(
        @InjectModel(MotorFailedLead.name)
        private motorFailedLeadModel: Model<MotorFailedLeadDocument>,
    ) {}

    async create(data: IMotorFailedLeadDoc): Promise<MotorFailedLeadDocument> {
        try {
            const createdLead = await this.motorFailedLeadModel.create(data);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MFLR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, updateData: UpdateObj): Promise<any> {
        try {
            const updateStatus = await this.motorFailedLeadModel.updateMany(condition, { $set: updateData });
            return Promise.resolve(updateStatus);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MFLR002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async insertOrUpdateDocument(
        itms_ticket_id: number,
        data: IMotorFailedLeadDoc,
    ): Promise<MotorFailedLeadDocument | null> {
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

            const result = await this.motorFailedLeadModel.findOneAndUpdate(filter, update, options).exec();
            console.log(result);
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MFLR003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async find<ConditionObj>(
        condition: ConditionObj,
        projection?: Record<string, unknown>,
        sortOptions?: Record<string, unknown>,
        skipValue?: number,
        limit?: number,
    ): Promise<MotorFailedLeadDocument[]> {
        try {
            const smeLeads: any = this.motorFailedLeadModel.find(condition, projection);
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
                throw new Error("Motor Leads not found");
            }
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MFLR004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
