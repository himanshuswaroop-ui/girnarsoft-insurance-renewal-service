import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IHealthRenewalTaggingFailedDoc } from "../interfaces/healthRenewalTaggingFailed.interface";
import {
    HealthRenewalTaggingFailed,
    HealthRenewalTaggingFailedDocument,
} from "../schema/healthRenewalTaggingFailed.schema";

@Injectable()
export class HealthRenewalTaggingFailedRepository {
    constructor(
        @InjectModel(HealthRenewalTaggingFailed.name)
        private healthRenewalTaggingFailedModel: Model<HealthRenewalTaggingFailedDocument>,
    ) {}

    async findByDateRange(startDate: Date, endDate: Date): Promise<IHealthRenewalTaggingFailedDoc[]> {
        try {
            return await this.healthRenewalTaggingFailedModel
                .find({ createdAt: { $gte: startDate, $lte: endDate }, tagged_status: { $ne: true } })
                .lean()
                .exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTFR002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async createIfNotExists(doc: IHealthRenewalTaggingFailedDoc) {
        try {
            const result: any = await this.healthRenewalTaggingFailedModel
                .findOneAndUpdate(
                    { itms_ticket_id: doc.itms_ticket_id },
                    { $setOnInsert: doc },
                    {
                        upsert: true,
                        new: true,
                        rawResult: true,
                        setDefaultsOnInsert: true,
                    },
                )
                .exec();

            return Promise.resolve({
                created: Boolean(result?.lastErrorObject?.upserted),
                doc: result?.value,
            });
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTFR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async findByItmsTicketId(itmsTicketId: number): Promise<IHealthRenewalTaggingFailedDoc | null> {
        try {
            return await this.healthRenewalTaggingFailedModel.findOne({ itms_ticket_id: itmsTicketId }).lean().exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTFR003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    // Claims each lead by incrementing repush_attempts before the PMS call, so the attempt is consumed even if
    // PMS times out or the process dies, and a concurrent run can't pick the same lead. Returns the claimed docs
    // with the incremented repush_attempts.
    async findEligibleForRepushAndClaim(
        cutoff: Date,
        limit: number,
        currentAttempts: number,
    ): Promise<IHealthRenewalTaggingFailedDoc[]> {
        try {
            // Old leads created before the repush fields existed have neither field and must never be picked:
            // the exact repush_attempts match already skips a missing field, is_repushed $exists makes it explicit
            const filter = {
                tagged_status: false,
                repush_attempts: currentAttempts,
                is_repushed: { $exists: true },
                createdAt: { $lte: cutoff },
            };
            const eligible = await this.healthRenewalTaggingFailedModel
                .find(filter)
                .sort({ createdAt: 1 })
                .limit(limit)
                .select({ _id: 1 })
                .lean()
                .exec();

            const claimed: IHealthRenewalTaggingFailedDoc[] = [];
            for (const { _id } of eligible) {
                const doc = await this.healthRenewalTaggingFailedModel
                    .findOneAndUpdate(
                        { _id, ...filter },
                        { $set: { is_repushed: true }, $inc: { repush_attempts: 1 } },
                        { new: true },
                    )
                    .lean()
                    .exec();
                if (doc) claimed.push(doc as IHealthRenewalTaggingFailedDoc);
            }

            return claimed;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTFR005", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateRepushResultById(id: string, update: Partial<IHealthRenewalTaggingFailedDoc>) {
        try {
            return await this.healthRenewalTaggingFailedModel.findByIdAndUpdate(id, { $set: update }).lean().exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTFR006", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateTaggedStatusByItmsId(itmsTicketId: number, taggedStatus: boolean) {
        try {
            return await this.healthRenewalTaggingFailedModel
                .findOneAndUpdate(
                    { itms_ticket_id: itmsTicketId },
                    { $set: { tagged_status: taggedStatus } },
                    { new: true },
                )
                .lean()
                .exec();
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTFR004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
