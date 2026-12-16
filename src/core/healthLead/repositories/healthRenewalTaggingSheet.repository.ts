import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import {
    HealthRenewalTaggingSheet,
    HealthRenewalTaggingSheetDocument,
} from "../schema/healthRenewalTaggingSheet.schema";

@Injectable()
export class HealthRenewalTaggingSheetRepository {
    constructor(
        @InjectModel(HealthRenewalTaggingSheet.name)
        private healthRenewalTaggingSheetModel: Model<HealthRenewalTaggingSheetDocument>,
    ) {}

    async insertOne(sheetData: Partial<HealthRenewalTaggingSheet>) {
        try {
            const created = await this.healthRenewalTaggingSheetModel.create(sheetData);
            return Promise.resolve(created);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, update: UpdateObj) {
        try {
            const updated = await this.healthRenewalTaggingSheetModel.findOneAndUpdate(condition, update, {
                new: true,
            });
            return Promise.resolve(updated);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTS002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async incrementProcessedRecords(docId: string, by = 1) {
        try {
            return await this.healthRenewalTaggingSheetModel
                .findOneAndUpdate({ doc_id: docId }, { $inc: { processed_records: by } }, { new: true })
                .lean()
                .exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTS003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async markReportSent(docId: string, reportDocId: string) {
        try {
            return await this.healthRenewalTaggingSheetModel
                .findOneAndUpdate(
                    { doc_id: docId },
                    { $set: { is_report_sent: true, report_doc_id: reportDocId } },
                    { new: true },
                )
                .lean()
                .exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTS004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
