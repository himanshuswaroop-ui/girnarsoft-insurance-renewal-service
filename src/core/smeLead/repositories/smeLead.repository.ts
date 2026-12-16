import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { SMELead, SMELeadDocument } from "../schema/smeLead.schema";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { ISMELeadDoc } from "../interfaces/smeLead.interface";

@Injectable()
export class SMELeadRepository {
    constructor(@InjectModel(SMELead.name) private smeLeadModel: Model<SMELeadDocument>) {}

    async findOne<ConditionObj>(condition: ConditionObj, projection?: any) {
        try {
            const lead = this.smeLeadModel.findOne(condition, projection).exec();
            return Promise.resolve(lead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // async find<ConditionObj>(condition: ConditionObj) {
    //     try {
    //         const smeLeads = this.smeLeadModel.find(condition);
    //         return Promise.resolve(smeLeads);
    //     } catch (err) {
    //         return Promise.reject(ResponseFormatter.getFormattedError("SLR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)));
    //     }
    // }

    async find<ConditionObj>(
        condition: ConditionObj,
        projection?: any,
        sortOptions?: any,
        skipValue?: number,
        limit?: number,
    ) {
        try {
            const smeLeads: any = this.smeLeadModel.find(condition, projection);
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
                ResponseFormatter.getFormattedError("SLR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async create(smeLead: ISMELeadDoc) {
        try {
            const createdLead = await this.smeLeadModel.create(smeLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateById<UpdateObj>(id: string, value: UpdateObj) {
        try {
            const updatedLead = this.smeLeadModel.findByIdAndUpdate(id, value, { new: true });
            return Promise.resolve(updatedLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async count<ConditionObj>(condition: ConditionObj) {
        try {
            const count = await this.smeLeadModel.countDocuments(condition).exec();
            return Promise.resolve(count);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async aggregate(pipeline: any[]) {
        try {
            const result = await this.smeLeadModel.aggregate(pipeline).exec();
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLR006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateMany<UpdateObj>(condition, value: UpdateObj) {
        try {
            const updatedLead = this.smeLeadModel.updateMany(condition, value);
            return Promise.resolve(updatedLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("SLR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
