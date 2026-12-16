import { Model } from "mongoose";
import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { BitlySheets, BitlySheetsDocument } from "../schema/bitly-sheets.schema";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";

@Injectable()
export class BitlySheetRepository {
    constructor(@InjectModel(BitlySheets.name) private bitlySheets: Model<BitlySheetsDocument>) {}

    async createDoc(sheetObj: BitlySheets) {
        try {
            const createdDoc = await this.bitlySheets.create(sheetObj);
            return Promise.resolve(createdDoc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLYS001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async findOneDoc<QueryObj>(query: QueryObj) {
        try {
            const doc = await this.bitlySheets.findOne(query);
            return Promise.resolve(doc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLYS002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async findByIdAndUpdate<UpdateObj>(id: any, update: UpdateObj) {
        try {
            const updatedDoc = await this.bitlySheets.findByIdAndUpdate(id, update, { new: true });
            return Promise.resolve(updatedDoc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLYS003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async findDocuments<ConditionObj>(query: ConditionObj) {
        try {
            const bitlySheetData = await this.bitlySheets.find(query).sort({ _id: -1 }).exec();
            return Promise.resolve(bitlySheetData);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLYS004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
