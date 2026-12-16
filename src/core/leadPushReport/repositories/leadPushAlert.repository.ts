import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
// import { IRnAlertData } from "../interfaces/renewalNoticeModule.interface";
import { ILeadPushAlertData } from "../interfaces/leadPushReport.interface";
// import { RenewalNoticeAlert, RenewalNoticeAlertDocument } from "../schema/renewalNoticeAlert.schema";
import { LeadPushAlert, LeadPushAlertDocument } from "../schema/leadPushAlert.schema";

@Injectable()
export class LeadPushAlertRepository {
    constructor(@InjectModel(LeadPushAlert.name) private leadPushAlertModel: Model<LeadPushAlertDocument>) {}

    async createOne(failed_lead_data: ILeadPushAlertData) {
        try {
            const createdDoc = await this.leadPushAlertModel.create(failed_lead_data);
            return Promise.resolve(createdDoc);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj>(conditionObj: ConditionObj) {
        try {
            const unresolvedAlerts = await this.leadPushAlertModel.find(conditionObj);
            return Promise.resolve(unresolvedAlerts);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateOne(id: string, updates: Partial<LeadPushAlert>) {
        try {
            const updatedDocument = await this.leadPushAlertModel.findByIdAndUpdate(
                id,
                { $set: updates },
                { new: true },
            );
            return updatedDocument;
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("LPAR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
