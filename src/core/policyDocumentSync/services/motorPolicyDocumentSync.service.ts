import { Injectable } from "@nestjs/common";
import * as fs from "fs-extra";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { PolicyReaderAPI } from "src/core/common/services/policyReaderAPI.service";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import {
    IPolicyDocumentSyncDoc,
    IPolicyDocumentSyncEvent,
} from "src/core/policyDocumentSync/interfaces/policyDocumentSync.interface";
import { MotorPolicyDocumentSyncRepository } from "src/core/policyDocumentSync/repositories/lob/motorPolicyDocumentSync.repository";
import { PolicyDocumentProcessingService } from "src/core/policyDocumentSync/services/policyDocumentProcessing.service";
import { ServiceError } from "src/decorators/service-error.decorator";
import { S3UtilityService } from "src/lib/awsUtility.lib";

@Injectable()
export class MotorPolicyDocumentSyncService {
    constructor(
        private readonly repository: MotorPolicyDocumentSyncRepository,
        private readonly policyDocumentProcessingService: PolicyDocumentProcessingService,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly configRepository: ConfigRepository,
        private readonly policyReaderAPI: PolicyReaderAPI,
        private readonly s3UtilityService: S3UtilityService,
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
                await this.maskDocumentStage(syncRecord);
            // fallthrough
            case Constants.POLICY_DOCUMENT_SYNC_STAGES.MASKING_SUCCESS:
                await this.updateMotorLeadStage(syncRecord);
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

    @ServiceError("MPDSS001", MessageConstants.POLICY_DOCUMENT_SYNC.MASKING_FAILED)
    private async maskDocumentStage(syncRecord: IPolicyDocumentSyncDoc) {
        syncRecord.s3_link_masked = await this.getMaskedPolicyDocumentLink(syncRecord);
        syncRecord.stage = Constants.POLICY_DOCUMENT_SYNC_STAGES.MASKING_SUCCESS;
        await this.repository.updateById(syncRecord._id, {
            s3_link_masked: syncRecord.s3_link_masked,
            stage: syncRecord.stage,
        });
    }

    @ServiceError("MPDSS002", MessageConstants.POLICY_DOCUMENT_SYNC.RENEWAL_SERVICE_UPDATE_FAILED)
    private async updateMotorLeadStage(syncRecord: IPolicyDocumentSyncDoc) {
        const updatedLead = await this.motorLeadRepository.updateOne(
            { lmw_mongo_id: syncRecord.lmw_mongo_id },
            {
                policy_doc_link: syncRecord.s3_link,
                masked_policy_doc_link: syncRecord.s3_link_masked,
            },
        );
        if (!updatedLead) {
            throw new Error(`Motor lead not found for LMW lead ${syncRecord.lmw_mongo_id}`);
        }
        syncRecord.stage = Constants.POLICY_DOCUMENT_SYNC_STAGES.RS_UPDATE_SUCCESS;
        await this.repository.updateById(syncRecord._id, { stage: syncRecord.stage });
    }

    @ServiceError("MPDSS003", MessageConstants.POLICY_DOCUMENT_SYNC.LMW_UPDATE_FAILED)
    private async updateLmwStage(syncRecord: IPolicyDocumentSyncDoc) {
        const policyDocumentLink = syncRecord.s3_link_masked || syncRecord.s3_link;
        await this.motorLmwApiService.updatePolicyDocumentLink(
            syncRecord.lmw_mongo_id,
            syncRecord.itms_ticket_id,
            policyDocumentLink,
        );
        syncRecord.stage = Constants.POLICY_DOCUMENT_SYNC_STAGES.LMW_UPDATE_SUCCESS;
        syncRecord.status = Constants.POLICY_DOCUMENT_SYNC_STATUS.SUCCESS;
        await this.repository.updateById(syncRecord._id, {
            stage: syncRecord.stage,
            status: syncRecord.status,
            last_error: "",
        });
    }

    private async getMaskedPolicyDocumentLink(syncRecord: IPolicyDocumentSyncDoc): Promise<string> {
        if (!syncRecord.eligibleForLMS || !syncRecord.s3_link?.includes("amazonaws.com")) {
            return "";
        }

        const [maskedPolicyConfig] = await this.configRepository.find({
            config_name: Constants.DB_CONFIG_KEYS.LMS_MASKED_POLICY_DOC_MAPPING,
        });
        const previousInsurerId = String(syncRecord.previous_insurer_id);
        if (!maskedPolicyConfig?.config_value?.insurer_ids?.[previousInsurerId]) {
            return "";
        }

        let maskedFilePath = "";
        try {
            const signedUrl = await this.s3UtilityService.getSignedUrl(syncRecord.s3_link);
            const maskedDocument = await this.policyReaderAPI.getMaskedPolicyDocWithPost(
                Constants.MODULE_NAMES.POLICY_DOCUMENT_SYNC,
                { policy_url: signedUrl },
                String(syncRecord.itms_ticket_id),
            );
            maskedFilePath = maskedDocument.filePath;
            const uploadResponse = await this.s3UtilityService.uploadToS3(
                {
                    key: `${Constants.POLICY_DOC_S3_PARENT_FOLDER}/maskedPolicies/${maskedDocument.fileName}`,
                    bucketName: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLBucket,
                },
                maskedFilePath,
            );
            if (!uploadResponse?.Location) {
                throw new Error(`Masked policy document S3 upload failed for LMW lead ${syncRecord.lmw_mongo_id}`);
            }
            return uploadResponse.Location;
        } catch (error) {
            return "";
        } finally {
            if (maskedFilePath) {
                await fs.remove(maskedFilePath).catch(() => undefined);
            }
        }
    }

    private validateEvent(event: IPolicyDocumentSyncEvent) {
        if (
            !event?.lob ||
            !event?.lmw_mongo_id ||
            !event?.itms_ticket_id ||
            !event?.doc_id ||
            typeof event?.eligibleForLMS !== "boolean" ||
            event?.previous_insurer_id === undefined ||
            event?.previous_insurer_id === null
        ) {
            throw new Error(
                "lob, lmw_mongo_id, itms_ticket_id, doc_id, eligibleForLMS and previous_insurer_id are required",
            );
        }
    }

    private stringifyError(error: any): string {
        const serializedError = JSON.stringify(error);
        return serializedError && serializedError !== "{}"
            ? serializedError
            : JSON.stringify(error?.message || String(error));
    }
}
