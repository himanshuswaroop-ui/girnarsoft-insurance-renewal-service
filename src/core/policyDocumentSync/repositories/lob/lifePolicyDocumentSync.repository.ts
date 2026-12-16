import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Constants } from "src/config/constants/constants";
import { IPolicyDocumentSyncDoc, IPolicyDocumentSyncEvent } from "../../interfaces/policyDocumentSync.interface";
import { LifePolicyDocumentSync, LifePolicyDocumentSyncDocument } from "../../schema/lob/lifePolicyDocumentSync.schema";

@Injectable()
export class LifePolicyDocumentSyncRepository {
    constructor(
        @InjectModel(LifePolicyDocumentSync.name)
        private readonly model: Model<LifePolicyDocumentSyncDocument>,
    ) {}

    async findOrCreate(event: IPolicyDocumentSyncEvent): Promise<IPolicyDocumentSyncDoc> {
        return this.model
            .findOneAndUpdate(
                { lmw_mongo_id: event.lmw_mongo_id },
                {
                    $setOnInsert: {
                        ...event,
                        stage: Constants.POLICY_DOCUMENT_SYNC_STAGES.INITIATED,
                        retry: 0,
                        status: Constants.POLICY_DOCUMENT_SYNC_STATUS.IN_PROGRESS,
                    },
                },
                { upsert: true, new: true, setDefaultsOnInsert: true },
            )
            .lean()
            .exec() as Promise<IPolicyDocumentSyncDoc>;
    }

    async updateById(id: string, value: Partial<IPolicyDocumentSyncDoc>) {
        return this.model.findByIdAndUpdate(id, { $set: value }, { new: true }).lean().exec();
    }
}
