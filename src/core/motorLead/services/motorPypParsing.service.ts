import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import moment = require("moment-timezone");
import { Logger } from "winston";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { PolicyReaderAPI } from "src/core/common/services/policyReaderAPI.service";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { EnqueuePypAddonParsingDto } from "../dto/pypAddonParsing.dto";
import { IAdvancedBotCohortEvent, IMotorLeadDoc } from "../interfaces/motorLead.interface";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { getQuotePayloadAddons } from "../utils/parserAddon.util";

interface PypLeadState {
    _id?: unknown;
    itms_ticket_id?: number;
    policy_doc_link?: string;
    pyp_parsing_retry_count?: number;
}

@Injectable()
export class MotorPypParsingService {
    private readonly activeProcessingTasks = new Set<Promise<void>>();

    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly configRepository: ConfigRepository,
        private readonly rabbitMqClient: RabbitMqClient,
        private readonly s3UtilityService: S3UtilityService,
        private readonly policyReaderAPI: PolicyReaderAPI,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async enqueueCatchup(request: EnqueuePypAddonParsingDto) {
        this.validateCatchupRequest(request);

        const cohortConfig = await this.findCohortConfig();
        const cohortTicketIds = this.getCohortTicketIds(cohortConfig);

        if (request.itms_ticket_id && !cohortTicketIds.includes(Number(request.itms_ticket_id))) {
            return this.getCatchupResponse(1, 0, 1);
        }
        if (!cohortTicketIds.length) {
            return this.getCatchupResponse(0, 0, 0);
        }

        const limit = Math.min(
            request.limit || Constants.ADVANCED_MOTOR_BOT_CONFIG.POLICY_PARSER.DEFAULT_BATCH_LIMIT,
            Constants.ADVANCED_MOTOR_BOT_CONFIG.POLICY_PARSER.MAX_BATCH_LIMIT,
        );
        const staleBefore = this.getStaleBefore();
        const condition: any = {
            status: Constants.LEAD_PUSH_STATUS.SUCCESS,
            push_lead_to_voicebot: true,
            policy_doc_link: { $exists: true, $nin: ["", null] },
            itms_ticket_id: request.itms_ticket_id ? Number(request.itms_ticket_id) : { $in: cohortTicketIds },
            $or: this.motorLeadRepository.getPypQueueableStatusConditions(request.force, staleBefore),
        };

        if (!request.itms_ticket_id) {
            condition.pyp_end_date = {
                $gte: moment(request.start_date).format("YYYY-MM-DD"),
                $lte: moment(request.end_date).format("YYYY-MM-DD"),
            };
        }

        const leads: IMotorLeadDoc[] = await this.motorLeadRepository.find(
            condition,
            {
                _id: 1,
                itms_ticket_id: 1,
                status: 1,
                push_lead_to_voicebot: 1,
                policy_doc_link: 1,
            },
            { _id: 1 },
            0,
            limit,
        );

        const results = await Promise.all(
            leads.map((lead) => this.enqueueLead(lead, request.force, true, staleBefore)),
        );
        const enqueued = results.filter(Boolean).length;
        return this.getCatchupResponse(leads.length, enqueued, leads.length - enqueued);
    }

    async enqueueLead(
        leadData: IMotorLeadDoc,
        force = false,
        cohortValidated = false,
        staleBefore = this.getStaleBefore(),
    ): Promise<boolean> {
        let claimedLead: PypLeadState | null = null;
        try {
            if (!this.isEligibleLead(leadData)) return false;

            if (!cohortValidated && !(await this.findCohortConfig(Number(leadData.itms_ticket_id)))) {
                return false;
            }

            claimedLead = await this.motorLeadRepository.claimForPypParsing(String(leadData._id), force, staleBefore);
            if (!claimedLead) return false;

            const published = await this.rabbitMqClient.producer(
                Constants.ADVANCED_MOTOR_BOT_CONFIG.QUEUE.EXCHANGE,
                Constants.ADVANCED_MOTOR_BOT_CONFIG.QUEUE.ROUTING_KEY,
                {
                    motor_lead_id: String(claimedLead._id),
                    itms_ticket_id: Number(claimedLead.itms_ticket_id),
                },
            );
            if (published) return true;

            await this.releaseClaim(claimedLead);
            return false;
        } catch (error) {
            if (claimedLead?._id) {
                await this.releaseClaim(claimedLead);
            }
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            const formattedError =
                error?.code && error?.message
                    ? error
                    : ResponseFormatter.getFormattedError(
                          "MPPS001",
                          MessageConstants.PYP_PARSING_ENQUEUE_FAILED,
                          detail,
                      );
            this.logger.error("MotorPypParsingService ~ enqueueLead ~ error:", {
                itms_ticket_id: leadData?.itms_ticket_id,
                error: formattedError,
            });
            return false;
        }
    }

    async processConsumerData(event: IAdvancedBotCohortEvent) {
        while (
            this.activeProcessingTasks.size >=
            Constants.ADVANCED_MOTOR_BOT_CONFIG.POLICY_PARSER.MAX_CONCURRENT_PROCESSING
        ) {
            await Promise.race(this.activeProcessingTasks);
        }

        const processingTask = this.processMessage(event);
        let trackedTask: Promise<void>;
        const releaseSlot = () => {
            this.activeProcessingTasks.delete(trackedTask);
        };
        trackedTask = processingTask.then(releaseSlot, releaseSlot);
        this.activeProcessingTasks.add(trackedTask);

        return processingTask;
    }

    async processDlqData(event: IAdvancedBotCohortEvent) {
        try {
            const ticketId = Number(event?.itms_ticket_id);
            if (!event?.motor_lead_id || !Number.isFinite(ticketId) || ticketId <= 0) return false;
            const now = new Date();
            await this.motorLeadRepository.updatePypParsing(
                {
                    _id: event.motor_lead_id,
                    itms_ticket_id: ticketId,
                    pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.FAILED,
                },
                {
                    pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.FAILED,
                    pyp_parsing_failed_at: now,
                },
                {
                    pyp_parsing_processing_at: "",
                    pyp_parsing_queued_at: "",
                },
            );
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            return Promise.reject(
                ResponseFormatter.getFormattedError("MPPS002", MessageConstants.PYP_PARSING_DLQ_FAILED, detail),
            );
        }
    }

    private async processMessage(event: IAdvancedBotCohortEvent) {
        let claimedLead: any | null = null;
        try {
            const ticketId = Number(event?.itms_ticket_id);
            if (!event?.motor_lead_id || !Number.isFinite(ticketId) || ticketId <= 0) {
                return { success: false, reQueue: false };
            }

            const lead: any = await this.motorLeadRepository.findOne({
                _id: event.motor_lead_id,
                itms_ticket_id: ticketId,
            });
            if (!lead) return { success: false, reQueue: false };
            if (lead.pyp_parsing_status === Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.SUCCESS) {
                return { success: true, reQueue: false };
            }

            const isEligible = this.isEligibleLead(lead);
            const cohortConfig = isEligible ? await this.findCohortConfig(ticketId) : null;

            if (!isEligible || !cohortConfig) {
                await this.markNoLongerEligible(event.motor_lead_id, ticketId);
                return { success: true, reQueue: false };
            }

            claimedLead = await this.motorLeadRepository.claimQueuedPypParsing(event.motor_lead_id, ticketId);
            if (!claimedLead) {
                return { success: true, reQueue: false };
            }

            const signedPolicyUrl = await this.s3UtilityService.getSignedUrl(claimedLead.policy_doc_link);
            const parserResponse = await this.policyReaderAPI.parsePolicyDocument(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                { policy_url: signedPolicyUrl, source: Constants.subSource.RENEWALS },
                String(claimedLead.itms_ticket_id),
                Constants.ADVANCED_MOTOR_BOT_CONFIG.POLICY_PARSER.TIMEOUT_MS,
            );
            if (Number(parserResponse?.status) !== 200 || !parserResponse?.data) {
                throw new Error(parserResponse?.errors || parserResponse?.message || "PYP policy parsing failed");
            }
            const addons = getQuotePayloadAddons(parserResponse.data);
            const now = new Date();

            await this.motorLeadRepository.updatePypParsing(
                {
                    _id: claimedLead._id,
                    itms_ticket_id: Number(claimedLead.itms_ticket_id),
                    pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.IN_PROGRESS,
                },
                {
                    addons,
                    pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.SUCCESS,
                    pyp_parsing_success_at: now,
                },
                {
                    pyp_parsing_last_error: "",
                    pyp_parsing_failed_at: "",
                    pyp_parsing_processing_at: "",
                    pyp_parsing_queued_at: "",
                },
            );
            return { success: true, reQueue: false };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            const formattedError =
                error?.code && error?.message
                    ? error
                    : ResponseFormatter.getFormattedError(
                          "MPPS003",
                          MessageConstants.PYP_POLICY_PARSING_FAILED,
                          detail,
                      );
            if (claimedLead?._id) {
                try {
                    await this.markParserFailure(claimedLead, formattedError);
                } catch (trackingError) {
                    this.logger.error("MotorPypParsingService ~ markParserFailure ~ error:", {
                        itms_ticket_id: event?.itms_ticket_id,
                        error: trackingError?.message || trackingError,
                    });
                }
            }
            const sanitizedError = this.sanitizeParserError(formattedError);
            this.logger.error("MotorPypParsingService ~ processMessage ~ error:", {
                itms_ticket_id: event?.itms_ticket_id,
                ...sanitizedError,
            });
            return { success: false, reQueue: false };
        }
    }

    private async markParserFailure(lead: PypLeadState, error: any) {
        const retryCount = Number(lead.pyp_parsing_retry_count || 0) + 1;
        const retriesExhausted = retryCount > Constants.RABBITMQ.RETRY_COUNT;
        const now = new Date();
        const sanitizedError = this.sanitizeParserError(error);

        await this.motorLeadRepository.updatePypParsing(
            {
                _id: lead._id,
                itms_ticket_id: Number(lead.itms_ticket_id),
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.IN_PROGRESS,
            },
            {
                pyp_parsing_status: retriesExhausted
                    ? Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.FAILED
                    : Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.QUEUED,
                pyp_parsing_retry_count: retryCount,
                pyp_parsing_last_error: sanitizedError,
                ...(retriesExhausted ? { pyp_parsing_failed_at: now } : { pyp_parsing_queued_at: now }),
            },
            {
                pyp_parsing_processing_at: "",
                ...(retriesExhausted ? { pyp_parsing_queued_at: "" } : { pyp_parsing_failed_at: "" }),
            },
        );
    }

    private async markNoLongerEligible(motorLeadId: string, itmsTicketId: number) {
        const now = new Date();
        await this.motorLeadRepository.updatePypParsing(
            {
                _id: motorLeadId,
                itms_ticket_id: itmsTicketId,
                pyp_parsing_status: {
                    $ne: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.SUCCESS,
                },
            },
            {
                pyp_parsing_status: Constants.ADVANCED_MOTOR_BOT_CONFIG.PARSING_STATUS.FAILED,
                pyp_parsing_last_error: {
                    message: "Lead is no longer eligible for PYP parsing",
                },
                pyp_parsing_failed_at: now,
            },
            {
                pyp_parsing_processing_at: "",
                pyp_parsing_queued_at: "",
            },
        );
    }

    private sanitizeParserError(error: any) {
        const errorDetail = this.getErrorDetail(error?.detail);
        const message = String(errorDetail || error?.message || "PYP policy parsing failed").slice(0, 1000);

        return {
            error_code: error?.code,
            message,
        };
    }

    private getErrorDetail(detail: unknown): string {
        if (typeof detail !== "string" || !detail) return "";

        try {
            const parsedDetail = JSON.parse(detail);
            if (typeof parsedDetail === "string") return parsedDetail;
            if (typeof parsedDetail?.errors === "string") return parsedDetail.errors;
            if (typeof parsedDetail?.response?.errors === "string") return parsedDetail.response.errors;
            if (typeof parsedDetail?.message === "string") return parsedDetail.message;
            if (typeof parsedDetail?.response === "string") return parsedDetail.response;
            if (typeof parsedDetail?.response?.message === "string") return parsedDetail.response.message;
        } catch (error) {
            return detail;
        }

        return detail;
    }

    private isEligibleLead(leadData: IMotorLeadDoc): boolean {
        const isS3PolicyDocument = Boolean(leadData?.policy_doc_link?.includes("amazonaws.com"));

        return Boolean(
            leadData?._id &&
                leadData?.itms_ticket_id &&
                isS3PolicyDocument &&
                leadData.status === Constants.LEAD_PUSH_STATUS.SUCCESS &&
                leadData.push_lead_to_voicebot === true,
        );
    }

    private async findCohortConfig(itmsTicketId?: number): Promise<any | null> {
        const condition: Record<string, any> = {
            config_name: Constants.ADVANCED_MOTOR_BOT_CONFIG.COHORT_CONFIG_NAME,
            productType: Constants.PRODUCT_TYPE_MAPPING.motor,
            "config_value.source": Constants.businessSource.B2B,
        };
        if (itmsTicketId) {
            condition["config_value.itms_ticket_ids"] = itmsTicketId;
        }
        const [cohortConfig] = await this.configRepository.find(condition);
        return cohortConfig || null;
    }

    private async releaseClaim(leadData: PypLeadState): Promise<void> {
        try {
            await this.motorLeadRepository.releasePypParsingClaim(String(leadData._id));
        } catch (error) {
            this.logger.error("MotorPypParsingService ~ releaseClaim ~ error:", {
                itms_ticket_id: leadData?.itms_ticket_id,
                error: error?.message || error,
            });
        }
    }

    private validateCatchupRequest(request: EnqueuePypAddonParsingDto) {
        if (request.itms_ticket_id) return;
        if (!request.start_date || !request.end_date) {
            throw new BadRequestException("Provide itms_ticket_id or both start_date and end_date");
        }
        if (moment(request.start_date).isAfter(moment(request.end_date))) {
            throw new BadRequestException("start_date must be before or equal to end_date");
        }
    }

    private getCohortTicketIds(cohortConfig: any): number[] {
        const ticketIds = Array.isArray(cohortConfig?.config_value?.itms_ticket_ids)
            ? cohortConfig.config_value.itms_ticket_ids
            : [];
        return Array.from(
            new Set(ticketIds.map(Number).filter((ticketId: number) => Number.isFinite(ticketId) && ticketId > 0)),
        );
    }

    private getStaleBefore() {
        return new Date(Date.now() - Constants.ADVANCED_MOTOR_BOT_CONFIG.POLICY_PARSER.STALE_AFTER_MINUTES * 60 * 1000);
    }

    private getCatchupResponse(scanned: number, enqueued: number, skipped: number) {
        const estimatedProcessingSeconds =
            enqueued * Constants.ADVANCED_MOTOR_BOT_CONFIG.POLICY_PARSER.ESTIMATED_SECONDS_PER_LEAD;
        return {
            success: true,
            message: enqueued ? "PYP parsing events queued" : "No PYP parsing events queued",
            data: {
                scanned,
                enqueued,
                skipped,
                estimated_processing_seconds: estimatedProcessingSeconds,
                estimated_processing_time: `${Math.ceil(estimatedProcessingSeconds / 60)} minute(s)`,
            },
        };
    }
}
