import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { LifePersistencyIntegrationRepository } from "../repositories/lifePersistencyIntegration.repository";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { LifePersistencyIntegrationDocument } from "../schema/lifePersistencyIntegration.schema";
import { HealthQuoteEngineService } from "src/core/common/services/HealthQuoteEngine.service";
import { MasterUploaderAPIService } from "src/core/common/services/masterUploaderAPI.service";
import { ServiceError } from "src/decorators/service-error.decorator";
import { IMasterUploaderPayload } from "src/core/common/interfaces/IMasterUploaderApiService.interface";

@Injectable()
export class LifePersistencyIntegrationProcessService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private lifePersistencyIntegrationRepository: LifePersistencyIntegrationRepository,
        private healthQuoteEngineService: HealthQuoteEngineService,
        private masterUploaderAPIService: MasterUploaderAPIService,
    ) {}

    @ServiceError("LPIPS001", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_PROCESS_FAILED)
    public async process(limitNum?: number) {
        const docs = await this.getLifePersistencyIntegrationDocs(limitNum);
        if (!docs?.length) {
            return Promise.resolve({ message: MessageConstants.NO_DATA_FOUND, processed: 0 });
        }

        const docIds = docs.map((d) => d._id);
        await this.markAsInProgress(docIds);

        let successCount = 0;
        let failedCount = 0;

        for (const doc of docs) {
            const result = await this.processDocument(doc);
            if (result.success) {
                successCount++;
            } else {
                failedCount++;
            }
        }

        return Promise.resolve({
            status: 200,
            message: "Processing complete",
            processed: docs.length,
            success: successCount,
            failed: failedCount,
        });
    }

    @ServiceError("LPIPS004", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_PROCESS_FAILED)
    private async processDocument(doc: LifePersistencyIntegrationDocument): Promise<{ success: boolean }> {
        try {
            const brokerageData = await this.fetchBrokerageData(doc);
            const masterUploaderPayload = this.buildMasterUploaderPayload(brokerageData, doc);

            const missingFields = this.getMissingRequiredFields(masterUploaderPayload);
            if (missingFields.length > 0) {
                this.logger.error("LifePersistencyIntegrationProcessService ~ process ~ Missing mandatory fields", {
                    missingFields,
                    masterUploaderPayload,
                });
                await this.markDocAsFailed(doc, `Missing mandatory fields: ${missingFields.join(", ")}`);
                return { success: false };
            }

            const masterUploaderResponse = await this.masterUploaderAPIService.createLifePersistencyIntegrationDoc(
                masterUploaderPayload,
                doc._id.toString(),
                Constants.MODULE_NAMES.LIFE_PERSISTENCY_INTEGRATION,
            );
            await this.markDocAsSuccess(doc, brokerageData, masterUploaderResponse);
            return { success: true };
        } catch (err) {
            this.logger.error(
                "LifePersistencyIntegrationProcessService ~ process ~ err for doc:",
                doc._id.toString(),
                err,
            );
            const errorMessage = this.extractErrorMessage(err);
            await this.markDocAsFailed(doc, errorMessage);
            return { success: false };
        }
    }

    @ServiceError("LPIPS005", MessageConstants.FAILED_TO_FETCH_LIFE_BROKERAGE_DATA)
    private async fetchBrokerageData(doc: LifePersistencyIntegrationDocument) {
        const brokeragePayload = { policy_number: doc.policy_number, insurer_id: doc.insurer_id };
        const brokerageResponse = await this.healthQuoteEngineService.fetchLifeIntegrationBrokerageData(
            brokeragePayload,
            doc._id.toString(),
            Constants.MODULE_NAMES.LIFE_PERSISTENCY_INTEGRATION,
        );
        if (brokerageResponse.status === 200 && brokerageResponse.data) {
            return brokerageResponse.data;
        }
        throw MessageConstants.FAILED_TO_FETCH_LIFE_BROKERAGE_DATA;
    }

    private buildMasterUploaderPayload(
        brokerageData: any,
        doc: LifePersistencyIntegrationDocument,
    ): IMasterUploaderPayload {
        return {
            policy_number: brokerageData?.policyNumber,
            payment_frequency: brokerageData?.paymentFrequency,
            net_premium: brokerageData?.netPremium,
            ptd: brokerageData?.ptd,
            policy_start_date: brokerageData?.policyStartDate,
            policy_status: brokerageData?.policyStatus,
            insurer_id: doc.insurer_id,
        };
    }

    private getMissingRequiredFields(payload: IMasterUploaderPayload): string[] {
        return Constants.LIFE_PERSISTENCY_INTEGRATION_REQUIRED_FIELDS.filter(
            (field) => payload[field] === undefined || payload[field] === null || payload[field] === "",
        );
    }

    @ServiceError("LPIPS006", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_PROCESS_FAILED)
    private async markDocAsFailed(doc: LifePersistencyIntegrationDocument, error: string) {
        const findCondition = { _id: doc._id };
        const updateCondition = {
            $set: {
                error,
                status: Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.FAILED,
                retry: doc.retry + 1,
            },
        };
        await this.lifePersistencyIntegrationRepository.update(findCondition, updateCondition);
    }

    @ServiceError("LPIPS007", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_PROCESS_FAILED)
    private async markDocAsSuccess(
        doc: LifePersistencyIntegrationDocument,
        brokerageData: any,
        masterUploaderResponse: any,
    ) {
        const findCondition = { _id: doc._id };
        const updateCondition = {
            $set: {
                brokerage_response: brokerageData,
                master_uploader_response: masterUploaderResponse,
                status: Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.SUCCESS,
                retry: 0,
            },
            $unset: { error: 1 },
        };
        await this.lifePersistencyIntegrationRepository.update(findCondition, updateCondition);
    }

    @ServiceError("LPIPS002", MessageConstants.NO_DATA_FOUND)
    private async getLifePersistencyIntegrationDocs(limitNum?: number) {
        const limit = limitNum ? limitNum : Constants.LIFE_PERSISTENCY_INTEGRATION_PROCESS_LIMIT;
        const findCondition = {
            status: {
                $in: [
                    Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.NEW,
                    Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.FAILED,
                ],
            },
            retry: { $lt: 3 },
        };
        const options = { limit, sortOptions: { _id: 1 } };
        const docs: LifePersistencyIntegrationDocument[] = await this.lifePersistencyIntegrationRepository.find(
            findCondition,
            {},
            options,
        );
        if (!docs?.length) {
            return Promise.resolve([]);
        }
        return Promise.resolve(docs);
    }

    @ServiceError("LPIPS003", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_PROCESS_FAILED)
    private async markAsInProgress(docIds: string[]) {
        const findCondition = { _id: { $in: docIds } };
        const updateCondition = { $set: { status: Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.IN_PROGRESS } };
        await this.lifePersistencyIntegrationRepository.updateMany(findCondition, updateCondition);
        return Promise.resolve(true);
    }

    private extractErrorMessage(err: any): string {
        if (err?.detail) {
            const parsed = typeof err.detail === "string" ? JSON.parse(err.detail) : err.detail;
            return parsed?.response?.errors?.[0]?.display_message || parsed?.message || err.message || "Unknown error";
        }
        if (err?.response?.data) {
            const data = err.response.data;
            return data?.errors?.[0]?.display_message || data?.message || JSON.stringify(data);
        }
        return err?.display_message || err?.message || JSON.stringify(err) || MessageConstants.INTERNAL_ERROR;
    }
}
