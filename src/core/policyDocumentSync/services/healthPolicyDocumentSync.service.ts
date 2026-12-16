import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { HealthLmwApiService } from "src/core/common/services/healthLmwApi.service";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import {
    IPolicyDocumentSyncDoc,
    IPolicyDocumentSyncEvent,
} from "src/core/policyDocumentSync/interfaces/policyDocumentSync.interface";
import { HealthPolicyDocumentSyncRepository } from "src/core/policyDocumentSync/repositories/lob/healthPolicyDocumentSync.repository";
import { PolicyDocumentProcessingService } from "src/core/policyDocumentSync/services/policyDocumentProcessing.service";
import { ServiceError } from "src/decorators/service-error.decorator";

@Injectable()
export class HealthPolicyDocumentSyncService {
    constructor(
        private readonly repository: HealthPolicyDocumentSyncRepository,
        private readonly policyDocumentProcessingService: PolicyDocumentProcessingService,
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly healthLmwApiService: HealthLmwApiService,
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
                await this.updateHealthLeadStage(syncRecord);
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

    @ServiceError("HPDSS001", MessageConstants.POLICY_DOCUMENT_SYNC.RENEWAL_SERVICE_UPDATE_FAILED)
    private async updateHealthLeadStage(syncRecord: IPolicyDocumentSyncDoc) {
        const updatedLead = await this.healthLeadRepository.updateOne(
            { lmw_mongo_id: syncRecord.lmw_mongo_id },
            {
                "previous_policy_details.file_name": syncRecord.s3_link,
            },
        );
        if (!updatedLead) {
            throw new Error(`Health lead not found for LMW lead ${syncRecord.lmw_mongo_id}`);
        }
        syncRecord.stage = Constants.POLICY_DOCUMENT_SYNC_STAGES.RS_UPDATE_SUCCESS;
        await this.repository.updateById(syncRecord._id, {
            stage: syncRecord.stage,
        });
    }

    @ServiceError("HPDSS002", MessageConstants.POLICY_DOCUMENT_SYNC.LMW_UPDATE_FAILED)
    private async updateLmwStage(syncRecord: IPolicyDocumentSyncDoc) {
        await this.healthLmwApiService.updatePolicyDocumentLink(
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
