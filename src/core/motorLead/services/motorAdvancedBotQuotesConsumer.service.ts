import { Inject, Injectable } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Constants } from "src/config/constants/constants";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { MotorAdvancedBotQuotesRepository } from "../repositories/motorAdvancedBotQuotes.repository";
import { MotorAdvancedBotQuotesService } from "./motorAdvancedBotQuotes.service";
import { InsurerGarageCountAPIService } from "src/core/common/services/insurerGarageCountAPI.service";
import { InsurerCsrConfigService } from "./insurerCsrConfig.service";
import { IAdvancedBotQuotesQueueMsg } from "../interfaces/motorAdvancedBotQuotes.interface";

/**
 * Finishes the quotes the api could not complete inside its 5 second window.
 *
 * One quote request is only topped up once within DEDUPE_WINDOW_MS. The request identity
 * includes the lead, effective idv, sorted addons and claim status, matching the redis cache key.
 */
@Injectable()
export class MotorAdvancedBotQuotesConsumerService {
    private readonly config = Constants.ADVANCED_BOT_QUOTES;

    constructor(
        private readonly motorAdvancedBotQuotesRepository: MotorAdvancedBotQuotesRepository,
        private readonly motorAdvancedBotQuotesService: MotorAdvancedBotQuotesService,
        private readonly insurerGarageCountAPIService: InsurerGarageCountAPIService,
        private readonly insurerCsrConfigService: InsurerCsrConfigService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async processConsumerData(message: IAdvancedBotQuotesQueueMsg) {
        const responseObj = {
            success: false,
            reQueue: false,
            responseData: message,
        };
        let quotesDoc: any = null;

        try {
            const uniqId = String(message?.uniq_id ?? "").trim();
            if (ValidationUtility.isEmpty(uniqId) || ValidationUtility.isEmpty(message?.asyncQuotesRequest)) {
                this.logger.error("MotorAdvancedBotQuotesConsumerService ~ invalid message, discarding:", { message });
                // Nothing retryable about a malformed message.
                return Promise.resolve({ ...responseObj, success: true });
            }
            const effectiveIdv = message?.asyncQuotesRequest?.idv;
            const isPrevPolicyClaimed = message?.asyncQuotesRequest?.isPrevPolicyClaimed === 1 ? 1 : 0;
            const requestedAddons = message?.addons ?? [];
            // Falls back to the quoted add-ons only for messages published before scoringAddons
            // existed, which can still be in the queue across a deploy.
            const scoringAddons = message?.scoringAddons ?? requestedAddons;
            const cacheKey = this.motorAdvancedBotQuotesService.getCacheKey(
                uniqId,
                effectiveIdv,
                requestedAddons,
                isPrevPolicyClaimed,
            );

            if (await this.isAlreadyProcessed(cacheKey)) {
                this.logger.info("MotorAdvancedBotQuotesConsumerService ~ already processed within window, ignoring:", {
                    uniqId,
                    cacheKey,
                });
                return Promise.resolve({ ...responseObj, success: true });
            }

            quotesDoc = await this.motorAdvancedBotQuotesRepository.create({
                uniq_id: uniqId,
                cache_key: cacheKey,
                status: Constants.ADVANCED_BOT_QUOTES_STATUS.IN_PROGRESS,
                attempts: 0,
                quote_response_completed: false,
                async_quotes_request: message.asyncQuotesRequest,
            });

            // rto and vehicle category both already travel with the message: rtoCode inside the
            // async quotes request body, vehicleCategory as the fw/tw segment.
            const garageCountPromise = this.insurerGarageCountAPIService.getInsurerCityGarageCount(
                message?.asyncQuotesRequest?.rtoCode,
                message?.vehicleCategory,
                uniqId,
            );
            const csrPromise = this.insurerCsrConfigService.getInsurerCsrMap();
            const cacheLatestSnapshot = async (asyncQuotesData: any) => {
                const formattedSnapshot = await this.motorAdvancedBotQuotesService.formatQuotesResponse(
                    uniqId,
                    asyncQuotesData,
                    scoringAddons,
                    await garageCountPromise,
                    await csrPromise,
                );
                await this.motorAdvancedBotQuotesService.cacheQuotes(
                    uniqId,
                    effectiveIdv,
                    requestedAddons,
                    formattedSnapshot,
                    isPrevPolicyClaimed,
                );
            };

            const pollResult = await this.motorAdvancedBotQuotesService.pollAsyncQuotes(
                uniqId,
                message.asyncQuotesRequest,
                message.vehicleCategory || "fw",
                {
                    maxAttempts: this.config.MAX_POLL_ATTEMPTS,
                    maxDurationMs: this.config.MAX_POLL_DURATION_MS,
                },
                cacheLatestSnapshot,
            );

            await this.motorAdvancedBotQuotesRepository.updateById(quotesDoc?._id, {
                status: pollResult.quoteResponseCompleted
                    ? Constants.ADVANCED_BOT_QUOTES_STATUS.SUCCESS
                    : Constants.ADVANCED_BOT_QUOTES_STATUS.INCOMPLETE,
                attempts: pollResult.attempts,
                quote_response_completed: pollResult.quoteResponseCompleted,
            });

            responseObj.success = true;
            return Promise.resolve(responseObj);
        } catch (err) {
            this.logger.error("MotorAdvancedBotQuotesConsumerService ~ processConsumerData ~ err:", {
                message,
                err,
            });
            await this.saveError(quotesDoc, err);
            // success:false lets RabbitMqClient apply its retry-with-delay, then the DLQ.
            return Promise.resolve(responseObj);
        }
    }

    async processDlqData(message: IAdvancedBotQuotesQueueMsg) {
        this.logger.error("MotorAdvancedBotQuotesConsumerService ~ processDlqData ~ retries exhausted:", { message });
        return Promise.resolve({ success: true, responseData: message });
    }

    /**
     * A doc for this quote request created inside the dedupe window means the top-up already ran.
     * FAILED docs are excluded so the queue's retry-with-delay can actually retry.
     */
    private async isAlreadyProcessed(cacheKey: string): Promise<boolean> {
        const createdAfter = new Date(Date.now() - this.config.DEDUPE_WINDOW_MS);
        const existingDoc = await this.motorAdvancedBotQuotesRepository.findOne({
            cache_key: cacheKey,
            createdAt: { $gte: createdAfter },
            status: { $ne: Constants.ADVANCED_BOT_QUOTES_STATUS.FAILED },
        });
        return !ValidationUtility.isEmpty(existingDoc);
    }

    private async saveError(quotesDoc: any, err: any): Promise<void> {
        try {
            if (!quotesDoc?._id) {
                return;
            }
            await this.motorAdvancedBotQuotesRepository.updateById(quotesDoc._id, {
                status: Constants.ADVANCED_BOT_QUOTES_STATUS.FAILED,
                errorMsg: JSON.stringify(err?.message ? { code: err.code, message: err.message } : err),
            });
        } catch (updateErr) {
            this.logger.error("MotorAdvancedBotQuotesConsumerService ~ saveError ~ err:", { updateErr });
        }
    }
}
