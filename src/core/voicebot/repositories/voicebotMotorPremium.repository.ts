import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { VoiceBotMotorPremiumDocument, VoiceBotMotorPremium } from "../schema/voicebotMotorPremium.schema";
import { IVoiceBotMotorPremiumData } from "../interfaces/voicebot.interface";

@Injectable()
export class VoiceBotMotorPremiumRepository {
    constructor(
        @InjectModel(VoiceBotMotorPremium.name) private voiceBotMotorPremiumModel: Model<VoiceBotMotorPremiumDocument>,
    ) {}

    async findOne<QueryObj>(query: QueryObj) {
        try {
            const doc = await this.voiceBotMotorPremiumModel.findOne(query).sort({ _id: -1 });
            return Promise.resolve(doc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("BTLYS002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async createMany(voicebotPremiumData: IVoiceBotMotorPremiumData[]) {
        try {
            const createdLead = await this.voiceBotMotorPremiumModel.insertMany(voicebotPremiumData);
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
}
