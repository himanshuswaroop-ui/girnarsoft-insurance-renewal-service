import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
    MotorTaggingEventReconLead,
    MotorTaggingEventReconLeadDocument,
} from "../schema/motorTaggingEventReconLead.schema";

@Injectable()
export class MotorTaggingEventReconLeadRepository {
    constructor(
        @InjectModel(MotorTaggingEventReconLead.name)
        private readonly motorTaggingEventReconLeadModel: Model<MotorTaggingEventReconLeadDocument>,
    ) {}

    async bulkWrite(operations: any[]) {
        if (!operations.length) {
            return null;
        }

        return this.motorTaggingEventReconLeadModel.bulkWrite(operations, { ordered: false });
    }
}
