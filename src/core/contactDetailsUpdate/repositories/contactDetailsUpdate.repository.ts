import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
// import { MotorLead, MotorLeadDocument } from "../schema/motorLead.schema";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { ContactDetailsUpdateDocument, ContactDetailsUpdate } from "../schema/contactDetailsUpdate.schema";
import { IContactDetailsUpdateDoc } from "../interfaces/contactDetailsUpdate.interface";

@Injectable()
export class ContactDetailsUpdateRepository {
    constructor(
        @InjectModel(ContactDetailsUpdate.name)
        private contactDetailsUpdateModel: Model<ContactDetailsUpdateDocument>,
    ) {}

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const lead = this.contactDetailsUpdateModel.findOne(condition).exec();
            return Promise.resolve(lead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }
    async createMany(contactDetailsUpdateRowData: IContactDetailsUpdateDoc[]) {
        try {
            const createdLead = await this.contactDetailsUpdateModel.insertMany(contactDetailsUpdateRowData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj>(conditionObj: ConditionObj) {
        try {
            const docs = await this.contactDetailsUpdateModel.find(conditionObj);
            return Promise.resolve(docs);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateById<UpdateObj>(id: string, value: UpdateObj) {
        try {
            const updatedLead = this.contactDetailsUpdateModel.findByIdAndUpdate(id, { $set: value }, { new: true });
            return Promise.resolve(updatedLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async findById(id: string) {
        try {
            const document = await this.contactDetailsUpdateModel.findById(id).exec();
            return Promise.resolve(document);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR005", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }

    async countDocuments<ConditionObj>(conditionObj: ConditionObj) {
        try {
            const count = await this.contactDetailsUpdateModel.countDocuments(conditionObj).exec();
            return Promise.resolve(count);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR006", MessageConstants.DB_QUERY_FAILED, JSON.stringify(error)),
            );
        }
    }

    async findWithOptions(query: any, limit: number, projection: any = null, skip = 0) {
        try {
            const records = await this.contactDetailsUpdateModel.find(query, projection).skip(skip).limit(limit);
            return Promise.resolve(records);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
