import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { LifeLeadRepository } from "src/core/lifeLead/repositories/lifeLead.repository";
import {
    IPolicyDocumentSyncDoc,
    IPolicyDocumentSyncEvent,
} from "src/core/policyDocumentSync/interfaces/policyDocumentSync.interface";
import { LifePolicyDocumentSyncRepository } from "src/core/policyDocumentSync/repositories/lob/lifePolicyDocumentSync.repository";
import { PolicyDocumentProcessingService } from "src/core/policyDocumentSync/services/policyDocumentProcessing.service";
import { ServiceError } from "src/decorators/service-error.decorator";

@Injectable()
export class LifePolicyDocumentSyncService {
    constructor(
        private readonly repository: LifePolicyDocumentSyncRepository,
        private readonly policyDocumentProcessingService: PolicyDocumentProcessingService,
        private readonly lifeLeadRepository: LifeLeadRepository,
        private readonly motorLmwApiService: MotorLmwApiService,
    ) {}

    async processConsumerData(event: IPolicyDocumentSyncEvent) {
        let syncRecord: IPolicyDocumentSyncDoc;
        try {
            this.validateEvent(event);
            syncRecord = await this.repository.findOrCreate(event);

            if (syncRecord.status === Constants.POLICY_DOCUMENT_SYNC_STATUS.SUCCESS) {
                return { success: true, reQueue: false, responseData: syncRecord };
            }

            await this.repository.updateById(syncRecord._id, {
                status: Constants.POLICY_DOCUMENT_SYNC_STATUS.IN_PROGRESS,
                last_error: "",
            });
            await this.processStages(syncRecord);
            return { success: true, reQueue: false, responseData: syncRecord };
        } catch (error) {
            if (syncRecord?._id) {
                await this.repository.updateById(syncRecord._id, {
                    retry: (syncRecord.retry || 0) + 1,
                    status: Constants.POLICY_DOCUMENT_SYNC_STATUS.FAILED,
                    last_error: this.stringifyError(error),
                });
            }
            return { success: false, reQueue: true, responseData: event };
        }
    }

    private async processStages(syncRecord: IPolicyDocumentSyncDoc) {
        switch (syncRecord.stage) {
            case Constants.POLICY_DOCUMENT_SYNC_STAGES.INITIATED:
                await this.uploadDocumentToS3Stage(syncRecord);
            // fallthrough
            case Constants.POLICY_DOCUMENT_SYNC_STAGES.S3_UPLOAD_SUCCESS:
                await this.updateLifeLeadStage(syncRecord);
            // fallthrough
            case Constants.POLICY_DOCUMENT_SYNC_STAGES.RS_UPDATE_SUCCESS:
                await this.updateLmwStage(syncRecord);
        }
    }

    private async uploadDocumentToS3Stage(syncRecord: IPolicyDocumentSyncDoc) {
        syncRecord.s3_link = await this.policyDocumentProcessingService.uploadDocumentToS3(syncRecord);
        syncRecord.stage = Constants.POLICY_DOCUMENT_SYNC_STAGES.S3_UPLOAD_SUCCESS;
        await this.repository.updateById(syncRecord._id, {
            s3_link: syncRecord.s3_link,
            stage: syncRecord.stage,
        });
    }

    @ServiceError("LPDSS001", MessageConstants.POLICY_DOCUMENT_SYNC.RENEWAL_SERVICE_UPDATE_FAILED)
    private async updateLifeLeadStage(syncRecord: IPolicyDocumentSyncDoc) {
        // LMW dedupes life leads, so several life_leads docs can share one lmw_mongo_id
        const updateResult: any = await this.lifeLeadRepository.updateMany(
            { lmw_mongo_id: syncRecord.lmw_mongo_id },
            { $set: { policy_doc_path: syncRecord.s3_link } },
        );
        if (!(updateResult?.matchedCount ?? updateResult?.n)) {
            throw new Error(`Life lead not found for LMW lead ${syncRecord.lmw_mongo_id}`);
        }
        syncRecord.stage = Constants.POLICY_DOCUMENT_SYNC_STAGES.RS_UPDATE_SUCCESS;
        await this.repository.updateById(syncRecord._id, {
            stage: syncRecord.stage,
        });
    }

    @ServiceError("LPDSS002", MessageConstants.POLICY_DOCUMENT_SYNC.LMW_UPDATE_FAILED)
    private async updateLmwStage(syncRecord: IPolicyDocumentSyncDoc) {
        await this.motorLmwApiService.updateLifePolicyDocumentLink(
            syncRecord.lmw_mongo_id,
            syncRecord.itms_ticket_id,
            syncRecord.s3_link,
        );
        syncRecord.stage = Constants.POLICY_DOCUMENT_SYNC_STAGES.LMW_UPDATE_SUCCESS;
        syncRecord.status = Constants.POLICY_DOCUMENT_SYNC_STATUS.SUCCESS;
        await this.repository.updateById(syncRecord._id, {
            stage: syncRecord.stage,
            status: syncRecord.status,
            last_error: "",
        });
    }

    private validateEvent(event: IPolicyDocumentSyncEvent) {
        if (!event?.lob || !event?.lmw_mongo_id || !event?.itms_ticket_id || !event?.doc_id) {
            throw new Error("lob, lmw_mongo_id, itms_ticket_id and doc_id are required");
        }
    }

    private stringifyError(error: any): string {
        const serializedError = JSON.stringify(error);
        return serializedError && serializedError !== "{}"
            ? serializedError
            : JSON.stringify(error?.message || String(error));
    }
}
