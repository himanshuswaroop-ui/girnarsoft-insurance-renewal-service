import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { IHealthOfflineData, IHealthOfflineInputData } from "../interfaces/health.interface";
import { HealthOfflineSyncRepository } from "../repositories/health.repository";
import { HealthOfflineSyncStatusCode } from "../schema/health.schema";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { GetOfflineSyncingProcessQueryDto } from "../dto/offlineSyncing.dto";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { HealthRenewalLmsApiService } from "src/core/common/services/healthRenewalLmsApi.service";

@Injectable()
export class HealthOfflineSyncService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private healthOfflineSyncRepository: HealthOfflineSyncRepository,
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private healthLeadRepository: HealthLeadRepository,
        private healthRenewalLmsApiService: HealthRenewalLmsApiService,
    ) {}

    async processConsumerData(leadData: IHealthOfflineInputData) {
        try {
            const existingLead = await this.healthOfflineSyncRepository.find({
                itms_ticket_id: leadData?.itmsTicketId,
            });

            if (!existingLead) {
                await this.createNewLead(leadData);
            }

            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: leadData,
            });
        } catch (err) {
            this.logger.error("🚀 ~ HealthOfflineSyncing ~ processConsumerData ~ err:", err);

            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: leadData,
            });
        }
    }

    async createNewLead(data: IHealthOfflineInputData) {
        try {
            const lead: IHealthOfflineData = {
                previous_policy_number: data.previousPolicyNumber,
                itms_ticket_id: data.itmsTicketId,
                previous_itms_ticket_id: data.previousItmsTicketId,
                source: data.source,
                sub_source: data.subSource,
                retry: 0,
                status: HealthOfflineSyncStatusCode.UNPICKED,
                insurerId: data.insurerId ?? null,
            };

            const createdLead = await this.healthOfflineSyncRepository.createLead(lead);

            return Promise.resolve(createdLead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processLead(query: GetOfflineSyncingProcessQueryDto) {
        try {
            const leadsToProcess: IHealthOfflineData[] = await this.getLeadsToProcess(query);

            if (!leadsToProcess?.length) {
                return { message: MessageConstants.OFFLINE_SYNCING_CRON_LEAD_NOT_FOUND };
            }

            await this.updateStatusToInProcess(leadsToProcess);

            for (const leadData of leadsToProcess) {
                try {
                    if (leadData.source === "PARTNER") {
                        await this.updateOfflineSyncStatus(
                            "Ignoring Partnership cases",
                            leadData,
                            Constants.OFFLINE_SYNCING_STATUS_CODE.SUCCESS,
                        );
                        continue;
                    }
                    const lmwResponse = await this.updateLeadStatusOnLmw(leadData);

                    // update the lead step in renewal health lms
                    this.syncHealthLeadToRenewalHealthLms(leadData);

                    await this.updateOfflineSyncStatus(
                        lmwResponse,
                        leadData,
                        Constants.OFFLINE_SYNCING_STATUS_CODE.SUCCESS,
                    );
                } catch (errprocess) {
                    this.logger.error("HealthOfflineSyncService ~ processLead ~ errprocess:", errprocess);
                    await this.updateOfflineSyncStatus(
                        errprocess,
                        leadData,
                        Constants.OFFLINE_SYNCING_STATUS_CODE.FAILED,
                    );
                }
            }

            return { message: MessageConstants.OFFLINE_SYNCING_CRON_SUCCESS };
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getLeadsToProcess(query: GetOfflineSyncingProcessQueryDto) {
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

            const leadsData = await this.healthOfflineSyncRepository.findMany(dbqQueryCondition, {}, dbQueryOptions);

            return leadsData;
        } catch (e) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async updateStatusToInProcess(leadToProcess: IHealthOfflineData[]) {
        try {
            const leadIds = [];

            for (const lead of leadToProcess) {
                leadIds.push(lead._id);
            }
            const updateValue = { status: Constants.OFFLINE_SYNCING_STATUS_CODE.IN_PROGRESS };

            await this.healthOfflineSyncRepository.updateMany({ _id: { $in: leadIds } }, updateValue);
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async updateLeadStatusOnLmw(lead: IHealthOfflineData) {
        try {
            const postData: ThirdPartyPostDto = {
                leadId: lead.itms_ticket_id?.toString(),
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.SYNC_OFFLINE_POS.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.SYNC_OFFLINE_POS.URL,
                body: {
                    itmsTicketId: lead.itms_ticket_id,
                    prevPolicyNumber: lead.previous_policy_number,
                    source: lead.source,
                    insurerId: lead.insurerId,
                },
            };

            const healthLmwResponse = await this.thirdPartyUtility.post2(postData);

            return Promise.resolve(healthLmwResponse);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "HOSS005",
                    MessageConstants.LMW_FAILED_RESPONSE,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async updateOfflineSyncStatus(lmwResponse: any, createdLead: IHealthOfflineData, status: number) {
        try {
            const updateValue: any = {
                lmw_response: JSON.stringify(lmwResponse),
                status,
            };

            if (status === Constants.OFFLINE_SYNCING_STATUS_CODE.FAILED) {
                updateValue.retry = createdLead?.retry + 1;
            }

            const updatedLead = await this.healthOfflineSyncRepository.updateById(createdLead._id, updateValue);
            return updatedLead;
        } catch (e) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    private async syncHealthLeadToRenewalHealthLms(leadData: IHealthOfflineData) {
        try {
            const condition = {
                "previous_policy_details.policy_number": leadData.previous_policy_number,
            };
            const projection = {
                _id: 1,
                "previous_policy_details.policy_number": 1,
                renewal_lms_id: 1,
            };
            const healthlead = await this.healthLeadRepository.findWithOptions(condition, projection, 0, 1);
            if (healthlead && healthlead[0].renewal_lms_id) {
                const requestbody = {
                    renewal_lms_lead_id: healthlead[0].renewal_lms_id,
                    lead_step_name: Constants.HEALTH_LEAD_STEP_NAME.POLICY_ISSUED,
                };
                await this.healthRenewalLmsApiService.updateLeadStepInRenewalLms(
                    "offlineSyncing",
                    String(healthlead[0].itms_ticket_id),
                    requestbody,
                );
            }
            return Promise.resolve(true);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("HOSS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
