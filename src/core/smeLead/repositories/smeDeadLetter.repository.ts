import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { SMEDeadLetter, SMEDeadLetterDocument } from "../schema/smeDeadLetter.schema";
import { ISMEDeadLetterLeadDoc } from "../interfaces/smeFailedLead.interface";

@Injectable()
export class SMEDeadLetterLeadRepository {
    constructor(@InjectModel(SMEDeadLetter.name) private smeDeadLetterModel: Model<SMEDeadLetterDocument>) {}

    async create(smeLead: ISMEDeadLetterLeadDoc) {
        try {
            const createdLead = await this.smeDeadLetterModel.create(smeLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HDLR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
