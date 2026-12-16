import { Inject, Injectable } from "@nestjs/common";
import { IMotorOfflineData, IMotorOfflineInputData } from "../interfaces/motor.interface";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { MotorOfflineSyncRepository } from "../repositories/motor.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { GetOfflineSyncingProcessQueryDto } from "../dto/offlineSyncing.dto";
import { map } from "lodash";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { MotorLeadRepository } from "../../motorLead/repositories/motorLead.repository";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";

@Injectable()
export class MotorOfflineSyncService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private motorOfflineSyncRepository: MotorOfflineSyncRepository,
        private rabbitMqClient: RabbitMqClient,
        private motorLeadRepository: MotorLeadRepository,
        private motorLmwApiService: MotorLmwApiService,
    ) {}

    async processConsumerData(leadData: IMotorOfflineInputData) {
        try {
            const existingLead = await this.motorOfflineSyncRepository.find({ itms_ticket_id: leadData.itmsTicketId });
            if (!existingLead) {
                await this.createNewLead(leadData);
            }

            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: leadData,
            });
        } catch (err) {
            this.logger.error("🚀 ~ MotorOfflineSyncing ~ processConsumerData ~ err:", err);
            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: leadData,
            });
        }
    }

    async createNewLead(leadData: IMotorOfflineInputData) {
        try {
            const newInputLeadData: IMotorOfflineData = {
                registration_number: leadData?.registrationNumber ?? "",
                engine_number: leadData?.engineNumber ?? "",
                chasis_number: leadData?.chasisNumber ?? "",
                itms_ticket_id: leadData?.itmsTicketId ?? "",
                previous_itms_ticket_id: leadData?.previousItmsTicketId ?? "",
                source: leadData?.source ?? "",
                sub_source: leadData?.subSource ?? "",
                retry: 0,
                status: Constants.OFFLINE_SYNCING_STATUS_CODE.UNPICKED,
                insurerId: leadData?.insurerId ?? null,
                policy_medium: leadData?.policyMedium?.toLowerCase() ?? "",
            };

            const createdLead = await this.motorOfflineSyncRepository.createLead(newInputLeadData);
            return createdLead;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOSS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    private logHeap(label: string): void {
        try {
            const mem = process.memoryUsage();
            this.logger.info(`HEAP_MONITOR [${label}]`, {
                heapUsed: `${Math.round(mem.heapUsed / 1024 / 1024)}MB`,
                heapTotal: `${Math.round(mem.heapTotal / 1024 / 1024)}MB`,
                rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
            });
        } catch (e) {
            // diagnostic logging must never disrupt the calling flow
        }
    }

    async processLead(query: GetOfflineSyncingProcessQueryDto) {
        try {
            this.logHeap("offlineSync:processLead:start");
            const leadsToProcess: IMotorOfflineData[] = await this.getLeadsToProcess(query);
            if (!leadsToProcess?.length) {
                return { message: MessageConstants.OFFLINE_SYNCING_CRON_LEAD_NOT_FOUND };
            }
            this.logHeap(`offlineSync:processLead:afterFetch:batchSize=${leadsToProcess.length}`);

            const updateIds = map(leadsToProcess, "_id");
            await this.motorOfflineSyncRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.OFFLINE_SYNCING_STATUS_CODE.IN_PROGRESS },
            );

            let leadIndex = 0;
            for (const leadData of leadsToProcess) {
                leadIndex++;
                try {
                    if (leadData.source === "PARTNER") {
                        await this.updateOfflineSyncStatus(
                            "Ignoring Partnership cases",
                            leadData,
                            Constants.OFFLINE_SYNCING_STATUS_CODE.SUCCESS,
                        );
                        continue;
                    }
                    if (!leadData.registration_number || leadData.registration_number?.length <= 4) {
                        throw new Error("Registration Number is required");
                    }
                    this.logHeap(`offlineSync:processLead:lead#${leadIndex}:beforeFindLead`);
                    // find lead details from motor lead collection
                    const leadDetails = await this.motorLeadRepository.findOne({
                        registration_number: leadData.registration_number,
                    });
                    this.logHeap(`offlineSync:processLead:lead#${leadIndex}:afterFindLead`);
                    const lmwMongoId = leadDetails?.lmw_mongo_id;
                    if (!lmwMongoId) {
                        throw new Error("Lead is not pushed from Renewal Service, Ignore this case");
                    }
                    // send data to lmw to mark status
                    const lmwResponse = await this.syncCaseOnLMW(leadData, lmwMongoId);
                    this.logHeap(`offlineSync:processLead:lead#${leadIndex}:afterLmwSync`);

                    // produce syncing event for motor lms
                    await this.produceRenewalMotorLeadUpdate(lmwMongoId);

                    await this.updateOfflineSyncStatus(
                        lmwResponse,
                        leadData,
                        Constants.OFFLINE_SYNCING_STATUS_CODE.SUCCESS,
                    );
                    this.logHeap(`offlineSync:processLead:lead#${leadIndex}:afterUpdate`);
                } catch (errprocess) {
                    this.logger.error("MotorOfflineSyncService ~ processLead ~ errprocess:", errprocess);
                    await this.updateOfflineSyncStatus(
                        errprocess,
                        leadData,
                        Constants.OFFLINE_SYNCING_STATUS_CODE.FAILED,
                    );
                }
            }

            this.logHeap("offlineSync:processLead:end");
            return { message: MessageConstants.OFFLINE_SYNCING_CRON_SUCCESS };
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOSS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    private async getLeadsToProcess(query: GetOfflineSyncingProcessQueryDto) {
        try {
            const dbqQueryCondition = {
                retry: { $lt: Constants.OFFLINE_SYNCING_MAX_RETRY_COUNT },
                status: {
                    $in: [Constants.OFFLINE_SYNCING_STATUS_CODE.FAILED, Constants.OFFLINE_SYNCING_STATUS_CODE.UNPICKED],
                },
            };
            const dbQueryOptions = {
                limit: query?.limit ?? Constants.OFFLINE_SYNCING_CRON_PROCESSING_LIMIT,
            };
            const leadsData = await this.motorOfflineSyncRepository.findMany(dbqQueryCondition, {}, dbQueryOptions);
            return leadsData;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOSS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    private async syncCaseOnLMW(leadToProcess: IMotorOfflineData, lmwMongoId: string) {
        try {
            const requestBody = this.prepareDataForLmwSyncApi(leadToProcess, lmwMongoId);
            const leadDetailsResponse = await this.motorLmwApiService.offlineSyncCases(
                Constants.MODULE_NAMES.OFFLINE_SYNCING,
                requestBody,
                leadToProcess.registration_number,
            );
            return leadDetailsResponse;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOSS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    private prepareDataForLmwSyncApi(leadToProcess: IMotorOfflineData, lmwMongoId: string) {
        const requestBody = {
            registrationNumber: leadToProcess?.registration_number,
            itmsTicketId: leadToProcess?.itms_ticket_id,
            source: leadToProcess?.source,
            insurerId: leadToProcess?.insurerId,
            renewalLeadId: lmwMongoId,
            policyMedium: leadToProcess.policy_medium,
        };
        return requestBody;
    }

    private async updateOfflineSyncStatus(lmwResponse: any, createdLead: IMotorOfflineData, status: number) {
        try {
            const updateValue: any = {
                lmw_response: JSON.stringify(lmwResponse),
                status,
            };
            if (status === Constants.OFFLINE_SYNCING_STATUS_CODE.FAILED) {
                updateValue.retry = createdLead?.retry + 1;
            }
            const updatedLead = await this.motorOfflineSyncRepository.updateById(createdLead._id, updateValue);
            return updatedLead;
        } catch (err) {
            this.logger.error("MotorOfflineSyncService ~ updateOfflineSyncStatus ~ err:", err);
            return true;
        }
    }

    private async produceRenewalMotorLeadUpdate(lmwMongoId: string) {
        try {
            // Prepare message as per the specified format
            const msgObject = {
                leadId: lmwMongoId,
                status: "23",
                subStatus: "0",
                newState: "Booked",
                method: "findOne",
                timestamp: Date.now(),
            };

            this.logger.info(
                "MotorOfflineSyncService ~ produceRenewalMotorLeadUpdate ~ Going to produce data to RMQ",
                { data: msgObject },
            );

            // Produce message to RabbitMQ
            await this.rabbitMqClient.producer(
                Constants.QUEUE_CONFIG.RENEWAL_MOTOR_LEAD_UPDATE_EXCHANGE,
                Constants.QUEUE_CONFIG.RENEWAL_MOTOR_LEAD_UPDATE_ROUTING_KEY,
                msgObject,
            );

            this.logger.info(
                "MotorOfflineSyncService ~ produceRenewalMotorLeadUpdate ~ Successfully produced message to RMQ",
            );
        } catch (err) {
            this.logger.error(
                "MotorOfflineSyncService ~ produceRenewalMotorLeadUpdate ~ Error producing message to RMQ:",
                err,
            );
        }
    }
}
