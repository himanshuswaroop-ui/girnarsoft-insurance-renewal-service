import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { VoiceBotCohort, VoiceBotCohortDocument } from "../schema/voicebotCohort.schema";
import { IVoiceBotCohortData } from "../interfaces/voicebot.interface";

@Injectable()
export class VoiceBotCohortRepository {
    constructor(@InjectModel(VoiceBotCohort.name) private voiceBotCohortModel: Model<VoiceBotCohortDocument>) {}

    async createMany(rows: IVoiceBotCohortData[]) {
        try {
            const createdDocs = await this.voiceBotCohortModel.insertMany(rows, { ordered: false });
            return Promise.resolve(createdDocs);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async findUnprocessedBatchAndMarkInProgress(
        product: string,
        limit: number,
        unprocessedStatus: number,
        maxRetryCount: number,
        inProgressStatus: number,
    ) {
        try {
            const docs = await this.voiceBotCohortModel
                .find({ status: unprocessedStatus, product, retry_count: { $lte: maxRetryCount } })
                .limit(limit)
                .lean();
            if (docs.length > 0) {
                const requestIds = docs.map((doc) => doc.request_id);
                await this.voiceBotCohortModel.updateMany(
                    {
                        request_id: { $in: requestIds },
                        product,
                        status: unprocessedStatus,
                        retry_count: { $lte: maxRetryCount },
                    },
                    { $set: { status: inProgressStatus }, $inc: { retry_count: 1 } },
                );
            }
            return Promise.resolve(docs);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async updateStatusByRequestId(requestId: number, product: string, status: number, message: string) {
        try {
            await this.voiceBotCohortModel.updateOne({ request_id: requestId, product }, { $set: { status, message } });
            return Promise.resolve(true);
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
