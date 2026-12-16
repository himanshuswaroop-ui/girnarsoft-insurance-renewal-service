import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { HealthDeadLetter, HealthDeadLetterDocument } from "../schema/healthDeadLetter.schema";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IHealthDeadLetterLeadDoc } from "../interfaces/healthFailedLead.interface";

@Injectable()
export class HealthDeadLetterLeadRepository {
    constructor(@InjectModel(HealthDeadLetter.name) private healthFailedLeadModel: Model<HealthDeadLetterDocument>) {}

    async create(healthLead: IHealthDeadLetterLeadDoc) {
        try {
            const createdLead = await this.healthFailedLeadModel.create(healthLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HDLR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
