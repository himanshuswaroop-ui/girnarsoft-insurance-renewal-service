import { Injectable } from "@nestjs/common";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { InjectModel } from "@nestjs/mongoose";
import { MotorOfflineLeadDetails, MotorOfflineLeadDetailsDocument } from "../schema/motorOfflineLeadDetails.schema";

export class MotorOfflineLeadDetailsRepository {
    constructor(
        @InjectModel(MotorOfflineLeadDetails.name)
        private motorOfflineLeadDetailsDocument: Model<MotorOfflineLeadDetailsDocument>,
    ) {}

    async create(data: Record<string, unknown>): Promise<MotorOfflineLeadDetailsDocument> {
        try {
            const createdLead = await this.motorOfflineLeadDetailsDocument.create(data);
            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOLDR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
