import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { IContactDetailsUpdateSheet } from "../interfaces/contactDetailsUpdate.interface";
import { ContactDetailsSheet, ContactDetailsSheetDocument } from "../schema/contactDetailsSheet.schema";

@Injectable()
export class ContactDetailsSheetRepository {
    constructor(
        @InjectModel(ContactDetailsSheet.name)
        private contactDetailsSheetModel: Model<ContactDetailsSheetDocument>,
    ) {}

    async insertOne(sheetData: IContactDetailsUpdateSheet) {
        try {
            const createdLead = await this.contactDetailsSheetModel.create(sheetData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, update: UpdateObj) {
        try {
            const updatedDoc = await this.contactDetailsSheetModel.findOneAndUpdate(condition, update, { new: true });
            return Promise.resolve(updatedDoc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUR003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
