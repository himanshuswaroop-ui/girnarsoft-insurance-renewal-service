import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MotorAdvancedBotQuotes, MotorAdvancedBotQuotesDocument } from "../schema/motorAdvancedBotQuotes.schema";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class MotorAdvancedBotQuotesRepository {
    constructor(
        @InjectModel(MotorAdvancedBotQuotes.name)
        private motorAdvancedBotQuotesModel: Model<MotorAdvancedBotQuotesDocument>,
    ) {}

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const doc = await this.motorAdvancedBotQuotesModel.findOne(condition).sort({ _id: -1 }).lean().exec();
            return Promise.resolve(doc);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MABQR001",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async create(data: Partial<MotorAdvancedBotQuotes>) {
        try {
            const createdDoc = await this.motorAdvancedBotQuotesModel.create(data);
            return Promise.resolve(createdDoc);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MABQR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateById<UpdateObj>(id: any, value: UpdateObj) {
        try {
            const updatedDoc = await this.motorAdvancedBotQuotesModel.findByIdAndUpdate(
                id,
                { $set: value },
                { new: true },
            );
            return Promise.resolve(updatedDoc);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MABQR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
