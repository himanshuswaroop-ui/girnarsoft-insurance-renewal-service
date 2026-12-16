import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IMotorDeadLetterLeadDoc } from "../interfaces/motorLead.interface";
import { MotorDeadLetter, MotorDeadLetterDocument } from "../schema/motorDeadLetter.schema";

@Injectable()
export class MotorDeadLetterLeadRepository {
    constructor(@InjectModel(MotorDeadLetter.name) private motorFailedLeadModel: Model<MotorDeadLetterDocument>) {}

    async create(motorLead: IMotorDeadLetterLeadDoc) {
        try {
            const createdLead = await this.motorFailedLeadModel.create(motorLead);
            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MDLR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
