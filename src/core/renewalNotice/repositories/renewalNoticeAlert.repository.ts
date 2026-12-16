import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IRnAlertData } from "../interfaces/renewalNoticeModule.interface";
import { RenewalNoticeAlert, RenewalNoticeAlertDocument } from "../schema/renewalNoticeAlert.schema";

@Injectable()
export class RenewalNoticeAlertRepository {
    constructor(
        @InjectModel(RenewalNoticeAlert.name) private renewalNoticeAlertModel: Model<RenewalNoticeAlertDocument>,
    ) {}

    async createOne(failed_rn_data: IRnAlertData) {
        try {
            const createdDoc = await this.renewalNoticeAlertModel.create(failed_rn_data);
            return Promise.resolve(createdDoc);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj>(conditionObj: ConditionObj) {
        try {
            const unresolvedAlerts = await this.renewalNoticeAlertModel.find(conditionObj);
            return Promise.resolve(unresolvedAlerts);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateOne(id: string, updates: Partial<RenewalNoticeAlert>) {
        try {
            const updatedDocument = await this.renewalNoticeAlertModel.findByIdAndUpdate(
                id,
                { $set: updates },
                { new: true },
            );
            return updatedDocument;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNAR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
