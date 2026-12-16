import { Inject, Injectable } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { isValidObjectId } from "mongoose";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { RedisCacheService } from "src/lib/redis.lib";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { MotorQuotesMiddlewareService } from "src/core/common/services/motorQuotesMiddlewareService";
import { InsurerGarageCountAPIService } from "src/core/common/services/insurerGarageCountAPI.service";
import { InsurerCsrConfigService } from "./insurerCsrConfig.service";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { MotorAdvancedBotQuotesDto } from "../dto/motorAdvancedBotQuotes.dto";
import {
    IAdvancedBotQuote,
    IAdvancedBotQuotesData,
    IAdvancedBotQuotesQueueMsg,
    IAdvancedBotQuotesResponse,
    IAsyncQuotesPollResult,
} from "../interfaces/motorAdvancedBotQuotes.interface";

/**
 * Quotes api consumed by arrow-head (through the voicebot orchestrator).
 *
 * before_call = true  -> poll async quotes for the longer pre-call window, ignoring
 *                        idv / skip_insurers, without using the cache.
 * before_call = false -> serve the matching idv/addons/claim-status cache when present. On a miss,
 *                        poll for at most SYNC_WINDOW_MS and cache the latest snapshot.
 *                        If still incomplete, queue the same request for background polling.
 * addons omitted      -> quote without add-ons.
 * skip_insurers is always a response-only filter; cached snapshots remain unfiltered.
 * Quotes are returned best score first.
 */
@Injectable()
export class MotorAdvancedBotQuotesService {
    private readonly config = Constants.ADVANCED_BOT_QUOTES;

    // Defaulted in code as well as config: a missing key here would silently flatten the tie
    // breaker to 0 for every quote, or let it reach 1 and collapse the tier boundary.
    private readonly withinTier = {
        WEIGHTS: { PRICE: 0.5, IDV: 0.25, CSR: 0.2, GARAGE: 0.05 },
        MAX_SCORE: 0.99,
        ...(Constants.ADVANCED_BOT_QUOTES_WITHIN_TIER ?? {}),
    };

    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly motorQuotesMiddlewareService: MotorQuotesMiddlewareService,
        private readonly insurerGarageCountAPIService: InsurerGarageCountAPIService,
        private readonly insurerCsrConfigService: InsurerCsrConfigService,
        private readonly redisCacheService: RedisCacheService,
        private readonly rabbitMqClient: RabbitMqClient,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getQuotes(reqBody: MotorAdvancedBotQuotesDto): Promise<IAdvancedBotQuotesResponse> {
        try {
            const requestStartedAt = Date.now();
            const uniqId = String(reqBody.uniq_id).trim();
            const beforeCall = reqBody.before_call === true;
            const addons = reqBody.addons ?? [];
            const idv = Number(reqBody.idv ?? 0);
            const isPrevPolicyClaimed = reqBody.isPrevPolicyClaimed ?? 0;
            const skipInsurers = (reqBody.skip_insurers ?? []).map((insurerId) => Number(insurerId));

            this.logger.info("MotorAdvancedBotQuotesService ~ getQuotes ~ request:", {
                uniqId,
                beforeCall,
                addons,
                idv,
                isPrevPolicyClaimed,
                skipInsurers,
            });

            const lead = await this.getMotorLead(uniqId);
            const vehicleCategory = this.resolveVehicleCategory(lead);
            // Scoring compares each quote against last year's cover, so it reads the pyp parse on
            // the lead rather than reqBody.addons - the latter only says what to quote for, and an
            // unparsed pyp must leave the add-on comparison out rather than score off the request.
            const customerAddons = Array.isArray(lead?.addons) ? lead.addons : [];

            // The pre-call path still ignores caller IDV, but both paths quote and score with the
            // same resolved add-ons. Claim status always defaults independently of lead data.
            const asyncQuotesRequest = this.motorQuotesMiddlewareService.prepareAsyncQuotesBodyFromMotorLead(
                lead,
                beforeCall ? { addons, isPrevPolicyClaimed } : { addons, idv, isPrevPolicyClaimed },
            );

            if (beforeCall) {
                const garageCountPromise = this.insurerGarageCountAPIService.getInsurerCityGarageCount(
                    lead?.rto_code,
                    vehicleCategory,
                    uniqId,
                );
                const csrPromise = this.insurerCsrConfigService.getInsurerCsrMap();
                const pollResult = await this.pollAsyncQuotes(uniqId, asyncQuotesRequest, vehicleCategory, {
                    maxAttempts: this.config.MAX_POLL_ATTEMPTS,
                    maxDurationMs: this.config.MAX_POLL_DURATION_MS,
                });
                const formattedQuotes = await this.formatQuotesResponse(
                    uniqId,
                    pollResult.asyncQuotesData,
                    customerAddons,
                    await garageCountPromise,
                    await csrPromise,
                );
                return this.buildResponse(formattedQuotes, []);
            }

            const effectiveIdv = asyncQuotesRequest?.idv;
            const effectiveClaimStatus = asyncQuotesRequest?.isPrevPolicyClaimed === 1 ? 1 : 0;
            const cacheKey = this.getCacheKey(uniqId, effectiveIdv, addons, effectiveClaimStatus);

            // The cache stores the latest unfiltered snapshot for this exact quote request.
            // skip_insurers is only a response filter, so an empty list must also use the cache.
            const cachedQuotes = await this.getCachedQuotes(uniqId, effectiveIdv, addons, effectiveClaimStatus);
            if (!ValidationUtility.isEmpty(cachedQuotes)) {
                this.logger.info("MotorAdvancedBotQuotesService ~ getQuotes ~ served from cache:", {
                    uniqId,
                    cacheKey,
                });
                return this.buildResponse(cachedQuotes, skipInsurers);
            }

            const pendingQuotes: IAdvancedBotQuotesData = {
                uniq_id: uniqId,
                minIdv: 0,
                maxIdv: 0,
                recommendedIdv: 0,
                quoteResponseCompleted: false,
                quotes: [],
            };
            const pendingTtlSec = Math.ceil((this.config.SYNC_WINDOW_MS + this.config.MAX_POLL_DURATION_MS) / 1000 + 5);
            const ownsPolling = await this.redisCacheService.setIfAbsent(cacheKey, pendingQuotes, pendingTtlSec);
            if (!ownsPolling) {
                const latestCachedQuotes = await this.getCachedQuotes(
                    uniqId,
                    effectiveIdv,
                    addons,
                    effectiveClaimStatus,
                );
                this.logger.info("MotorAdvancedBotQuotesService ~ getQuotes ~ polling already in progress:", {
                    uniqId,
                    cacheKey,
                });
                return this.buildResponse(latestCachedQuotes ?? pendingQuotes, skipInsurers);
            }

            // Both started before polling and awaited only at formatting: run sequentially they
            // would add their latency after the 5s window has already closed. Neither rejects.
            const garageCountPromise = this.insurerGarageCountAPIService.getInsurerCityGarageCount(
                lead?.rto_code,
                vehicleCategory,
                uniqId,
            );
            const csrPromise = this.insurerCsrConfigService.getInsurerCsrMap();

            // Lead lookup and Redis coordination are part of the same 5 second api window.
            const remainingSyncWindowMs = Math.max(1, this.config.SYNC_WINDOW_MS - (Date.now() - requestStartedAt));
            const pollResult = await this.pollAsyncQuotes(uniqId, asyncQuotesRequest, vehicleCategory, {
                maxAttempts: this.config.MAX_POLL_ATTEMPTS,
                maxDurationMs: remainingSyncWindowMs,
            });
            const formattedQuotes = await this.formatQuotesResponse(
                uniqId,
                pollResult.asyncQuotesData,
                customerAddons,
                await garageCountPromise,
                await csrPromise,
            );

            if (!pollResult.quoteResponseCompleted) {
                // Cache before publishing so the worker can only replace this with a newer snapshot.
                // Both operations continue after the customer-facing response has been returned.
                void this.cacheQuotes(uniqId, effectiveIdv, addons, formattedQuotes, effectiveClaimStatus).then(() =>
                    this.publishQuotesEvent({
                        uniq_id: uniqId,
                        vehicleCategory,
                        asyncQuotesRequest,
                        addons,
                        scoringAddons: customerAddons,
                    }),
                );
            } else {
                void this.cacheQuotes(uniqId, effectiveIdv, addons, formattedQuotes, effectiveClaimStatus);
            }

            return this.buildResponse(formattedQuotes, skipInsurers);
        } catch (err) {
            this.logger.error("MotorAdvancedBotQuotesService ~ getQuotes ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MABQS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    /**
     * Hits the async quotes api repeatedly until quoteResponseCompleted is true or a cap is hit.
     * A failed hit does not abort the poll - the last successful response is kept as the
     * fallback, matching the "last response wins" behaviour of the timed out path.
     *
     * Both caps live in the do/while condition so termination is guaranteed by the loop itself.
     * The limits are sanitised first: they come from the S3 managed constants file, and a
     * missing key would otherwise make every `>=`/`<` comparison against NaN false and let the
     * poll run forever.
     */
    async pollAsyncQuotes(
        uniqId: string,
        asyncQuotesRequest: Record<string, any>,
        vehicleCategory: string,
        limits: { maxAttempts: number; maxDurationMs: number },
        onPoll?: (asyncQuotesData: any) => Promise<void>,
    ): Promise<IAsyncQuotesPollResult> {
        // The last resort fallbacks are literals on purpose: they must not depend on the same
        // constants object whose absence they are guarding against.
        const maxAttempts = this.toPositiveInt(limits?.maxAttempts ?? this.config.MAX_POLL_ATTEMPTS, 20);
        const maxDurationMs = this.toPositiveInt(limits?.maxDurationMs ?? this.config.MAX_POLL_DURATION_MS, 30000);
        const pollIntervalMs = this.toPositiveInt(this.config.POLL_INTERVAL_MS, 500);

        const startedAt = Date.now();
        let attempts = 0;
        let asyncQuotesData: any = null;
        let lastError: any = null;

        do {
            attempts += 1;
            try {
                asyncQuotesData = await this.motorQuotesMiddlewareService.getAsyncQuotesData(
                    Constants.MODULE_NAMES.ADVANCED_BOT_QUOTES,
                    asyncQuotesRequest,
                    uniqId,
                    vehicleCategory,
                );
                if (onPoll) {
                    try {
                        await onPoll(asyncQuotesData);
                    } catch (cacheErr) {
                        this.logger.error("MotorAdvancedBotQuotesService ~ pollAsyncQuotes ~ cache update failed:", {
                            uniqId,
                            attempts,
                            err: cacheErr,
                        });
                    }
                }
            } catch (err) {
                lastError = err;
                this.logger.error("MotorAdvancedBotQuotesService ~ pollAsyncQuotes ~ attempt failed:", {
                    uniqId,
                    attempts,
                    err,
                });
            }

            if (asyncQuotesData?.quoteResponseCompleted === true) {
                this.logger.info("MotorAdvancedBotQuotesService ~ pollAsyncQuotes ~ completed:", {
                    uniqId,
                    attempts,
                    elapsedMs: Date.now() - startedAt,
                });
                return { asyncQuotesData, quoteResponseCompleted: true, attempts };
            }

            // Stop if no attempt is left, or if sleeping would already put us past the window -
            // there would be no time to poll again afterwards. Without the pollIntervalMs term
            // the 5s api path returns at ~5.1s, blowing a customer facing budget.
            if (attempts >= maxAttempts || Date.now() - startedAt + pollIntervalMs >= maxDurationMs) {
                break;
            }
            await this.sleep(pollIntervalMs);
        } while (attempts < maxAttempts && Date.now() - startedAt < maxDurationMs);

        if (!asyncQuotesData) {
            throw lastError?.code && lastError?.message
                ? lastError
                : ResponseFormatter.getFormattedError(
                      "MABQS002",
                      MessageConstants.BROKERAGE_PREMIUM_API_FAILED,
                      JSON.stringify(lastError ?? {}),
                  );
        }

        this.logger.info("MotorAdvancedBotQuotesService ~ pollAsyncQuotes ~ incomplete, returning last response:", {
            uniqId,
            attempts,
            elapsedMs: Date.now() - startedAt,
        });
        return { asyncQuotesData, quoteResponseCompleted: false, attempts };
    }

    /**
     * Maps an async quotes `data` node onto the quotes api response body and attaches the
     * best plan recommender score to every quote.
     */
    async formatQuotesResponse(
        uniqId: string,
        asyncQuotesData: any,
        customerAddons: string[],
        garageCountByInsurerId: Record<string, number> = {},
        csrByInsurerId: Record<string, number> = {},
    ): Promise<IAdvancedBotQuotesData> {
        try {
            const asyncQuotes: any[] = Array.isArray(asyncQuotesData?.quotes) ? asyncQuotesData.quotes : [];
            const scores = this.calculateQuoteScores(
                asyncQuotes,
                customerAddons,
                csrByInsurerId,
                garageCountByInsurerId,
            );

            const quotes: IAdvancedBotQuote[] = asyncQuotes.map((quote, index) => ({
                score: scores[index],
                policyCaseType: quote?.policyCaseType,
                insurerId: quote?.insurerId,
                insurerName: quote?.insurerName,
                policyTenure: quote?.policyTenure,
                odTenure: quote?.odTenure,
                tpTenure: quote?.tpTenure,
                planId: quote?.planId,
                planName: quote?.planName,
                isBasicPlan: quote?.isBasicPlan,
                idv: quote?.idv,
                secondYearIdv: quote?.secondYearIdv,
                thirdYearIdv: quote?.thirdYearIdv,
                minIdv: quote?.minIdv,
                maxIdv: quote?.maxIdv,
                basicODPremium: quote?.basicODPremium,
                basicTPPremium: quote?.basicTPPremium,
                finalODPremium: quote?.finalODPremium,
                finalTPPremium: quote?.finalTPPremium,
                finalAddOnPremium: quote?.finalAddOnPremium,
                finalPremium: quote?.finalPremium,
                policyStartDate: quote?.policyStartDate,
                policyEndDate: quote?.policyEndDate,
                odPolicyStartDate: quote?.odPolicyStartDate,
                odPolicyEndDate: quote?.odPolicyEndDate,
                tpPolicyStartDate: quote?.tpPolicyStartDate,
                tpPolicyEndDate: quote?.tpPolicyEndDate,
                addOns: this.mapAddOnKeys(quote?.addOns),
            }));

            return {
                uniq_id: uniqId,
                minIdv: asyncQuotesData?.minIdv ?? 0,
                maxIdv: asyncQuotesData?.maxIdv ?? 0,
                recommendedIdv: asyncQuotesData?.recommendedIdv ?? 0,
                quoteResponseCompleted: asyncQuotesData?.quoteResponseCompleted === true,
                quotes,
            };
        } catch (err) {
            throw ResponseFormatter.getFormattedError("MABQS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }

    /**
     * Best plan recommender:
     *   score = add_on_combination_score + within_tier_score
     *
     * The combination score is an integer built from powers of two over the add-ons the customer
     * held last year, so a plan covering a more important add-on can never be caught by one
     * covering less important ones. The within-tier score only orders plans that cover the same
     * combination:
     *   within_tier = (0.5*price + 0.25*idv + 0.2*csr + 0.05*garage) * MAX_SCORE
     *
     * Premium and idv ranges are min-max normalised across the quotes fetched in this run, so
     * they shift as more insurers respond. csr comes from the config collection per insurer
     * (range scoped by CSR_RANGE_SCOPE); cashless garage counts are rto specific and come from
     * the garage count api, so their range is always the quoted insurers' counts in that rto.
     *
     * Scoring happens before any skip_insurers filtering, so a quote keeps the same score
     * whether it is served fresh or from cache.
     */
    private calculateQuoteScores(
        asyncQuotes: any[],
        customerAddons: string[],
        csrByInsurerId: Record<string, number>,
        garageCountByInsurerId: Record<string, number>,
    ): number[] {
        const weights = this.withinTier.WEIGHTS;
        const rankedAddons = this.getRankedCustomerAddons(customerAddons);

        // "This Premium" / "This IDV" per quote, ranges across the quotes fetched so far.
        const premiums = asyncQuotes.map((quote) => this.toNumber(quote?.finalPremium));
        const idvs = asyncQuotes.map((quote) => this.toNumber(quote?.idv));
        const premiumRange = this.getRange(premiums);
        const idvRange = this.getRange(idvs);

        // "This CSR" per quote, from the config doc. null = we have no csr for that insurer.
        // Unknowns are excluded from the range so one gap cannot stretch the denominator and
        // flatten the spread between the insurers we do have data for.
        const csrs = asyncQuotes.map((quote) => this.getInsurerCsr(quote, csrByInsurerId));
        const knownCsrs = csrs.filter((csr): csr is number => csr !== null);
        const csrRange = this.resolveRange(
            this.config.CSR_RANGE_SCOPE,
            knownCsrs,
            Object.values(csrByInsurerId ?? {}).map((csr) => this.toNumber(csr)),
        );

        // "This Insurer Garages" per quote, from the per rto garage count api. An insurer absent
        // from that response genuinely has no cashless garages in this rto, so 0 is real data and
        // belongs in the range - unlike a missing csr.
        const garages = asyncQuotes.map((quote) => this.getInsurerGarages(quote, garageCountByInsurerId));
        const garageRange = this.getRange(garages);

        if (knownCsrs.length !== csrs.length) {
            this.logger.warn("MotorAdvancedBotQuotesService ~ calculateQuoteScores ~ csr missing for insurers:", {
                insurerIds: asyncQuotes.filter((_, i) => csrs[i] === null).map((quote) => quote?.insurerId),
                unknownScore: this.config.CSR_UNKNOWN_SCORE,
            });
        }

        return asyncQuotes.map((quote, index) => {
            // A lower premium is better. Keep an all-equal quote set at 0, consistent with the
            // other non-discriminating score components, instead of turning 1 - 0 into 1.
            const priceScore =
                premiumRange.max === premiumRange.min
                    ? 0
                    : 1 - this.normalise(premiums[index], premiumRange.min, premiumRange.max);
            const idvScore = this.normalise(idvs[index], idvRange.min, idvRange.max);
            const csrScore =
                csrs[index] === null
                    ? this.config.CSR_UNKNOWN_SCORE
                    : this.normalise(csrs[index], csrRange.min, csrRange.max);
            const garageScore = this.normalise(garages[index], garageRange.min, garageRange.max);

            // Scaled below 1 so the best plan of one tier cannot reach the floor of the tier above.
            const withinTierScore =
                (weights.PRICE * priceScore +
                    weights.IDV * idvScore +
                    weights.CSR * csrScore +
                    weights.GARAGE * garageScore) *
                this.withinTier.MAX_SCORE;

            const combinationScore = this.calculateCombinationScore(quote, rankedAddons);

            // Two decimals keeps the fraction inside the N.00 - N.99 band the tiers rely on. The
            // sum is rounded again because adding a float to an integer reintroduces the error.
            return Math.round((combinationScore + Math.round(withinTierScore * 100) / 100) * 100) / 100;
        });
    }

    /**
     * The customer's previous add-ons, ranked and weighted into position points.
     *
     * Sorted by the universe's individual rank, then position i of N scores 2^(N-i). Powers of
     * two are what make the ordering absolute: position i is worth more than every position
     * below it combined, so no combination of lesser add-ons can ever add up to a better one.
     *
     * Structural add-ons and anything outside the universe are dropped before N is counted -
     * they are compulsory or policy-type driven, so they carry no signal about insurer fit.
     */
    private getRankedCustomerAddons(customerAddons: string[]): Array<{ key: string; aliases: string[]; points: number }> {
        const universe: any[] = Array.isArray(Constants.ADVANCED_BOT_QUOTES_ADDON_UNIVERSE)
            ? Constants.ADVANCED_BOT_QUOTES_ADDON_UNIVERSE
            : [];
        if (!Array.isArray(customerAddons) || customerAddons.length === 0 || universe.length === 0) {
            return [];
        }

        const entryByKey = new Map<string, any>();
        universe.forEach((entry) => {
            [entry?.key, ...(entry?.aliases ?? [])].forEach((key) => {
                if (!ValidationUtility.isEmpty(key)) {
                    entryByKey.set(String(key).toLowerCase(), entry);
                }
            });
        });

        // Keyed by canonical key so two spellings of the same add-on cannot take two positions
        // and inflate N.
        const matchedAddons = new Map<string, any>();
        customerAddons.forEach((addon) => {
            const entry = entryByKey.get(String(addon ?? "").toLowerCase());
            if (entry && entry.structural !== true) {
                matchedAddons.set(entry.key, entry);
            }
        });

        const rankedAddons = Array.from(matchedAddons.values()).sort(
            (a, b) => this.toNumber(a?.rank) - this.toNumber(b?.rank),
        );
        return rankedAddons.map((entry, index) => ({
            key: entry.key,
            aliases: entry?.aliases ?? [],
            points: Math.pow(2, rankedAddons.length - (index + 1)),
        }));
    }

    /**
     * Sum of the position points for the previous add-ons this quote actually covers. A lead
     * whose pyp could not be parsed has no ranked add-ons, which scores every quote 0 here and
     * leaves the within-tier dimensions to decide the order on their own.
     */
    private calculateCombinationScore(
        quote: any,
        rankedAddons: Array<{ key: string; aliases: string[]; points: number }>,
    ): number {
        return rankedAddons.reduce(
            (score, addon) => (this.isAddOnCovered(quote, addon.key, addon.aliases) ? score + addon.points : score),
            0,
        );
    }

    /**
     * Min/max denominator for one score component.
     *   "quotes" -> scoped to the insurers that returned a quote in this run. Comparing like
     *               with like, but a quote's score shifts as more insurers respond.
     *   "config" -> scoped to every insurer in the config doc. Stable across a partial and a
     *               complete quote set, at the cost of insurers that never quote widening the
     *               range and compressing the real spread.
     * An empty list yields {0,0}, which normalise() turns into a 0 score for that component.
     */
    private resolveRange(
        scope: string,
        perQuoteValues: number[],
        configValues: number[],
    ): { min: number; max: number } {
        return this.getRange(scope === "config" ? configValues : perQuoteValues);
    }

    private getRange(values: number[]): { min: number; max: number } {
        if (!values || values.length === 0) {
            return { min: 0, max: 0 };
        }
        return { min: Math.min(...values), max: Math.max(...values) };
    }

    /** null when we hold no csr for this insurer, which is scored differently from a low csr. */
    private getInsurerCsr(quote: any, csrByInsurerId: Record<string, number>): number | null {
        const csr = this.toNumber(csrByInsurerId?.[String(quote?.insurerId)]);
        return csr > 0 ? csr : null;
    }

    /** Absent from the garage count response means no cashless garages in this rto, ie a real 0. */
    private getInsurerGarages(quote: any, garageCountByInsurerId: Record<string, number>): number {
        return this.toNumber(garageCountByInsurerId?.[String(quote?.insurerId)]);
    }

    /** Whether this quote offers an add-on the customer held on last year's policy. */
    private isAddOnCovered(quote: any, addonFlag: string, aliases: string[] = []): boolean {
        const quoteAddonKey = this.resolveQuoteAddonKey(addonFlag, aliases);
        const addOn = quote?.addOns?.[quoteAddonKey];
        if (addOn) {
            return String(addOn?.isAvailable).toUpperCase() === "Y";
        }
        const availableAddOns = quote?.availableAddOns;
        return (
            Array.isArray(availableAddOns) &&
            (availableAddOns.includes(quoteAddonKey) || availableAddOns.includes(addonFlag))
        );
    }

    /**
     * Add-on flag -> the key the quotes api nests it under in addOns. Aliases are tried after the
     * canonical key, so an add-on whose key map entry still uses an older spelling resolves
     * instead of falling through to a lookup that can only ever miss and score 0.
     */
    private resolveQuoteAddonKey(addonFlag: string, aliases: string[] = []): string {
        const addOnKeyMap = Constants.ADVANCED_BOT_QUOTES_ADDON_KEY_MAP ?? {};
        for (const candidate of [addonFlag, ...aliases]) {
            if (!ValidationUtility.isEmpty(candidate) && addOnKeyMap[candidate]) {
                return addOnKeyMap[candidate];
            }
        }
        return addonFlag;
    }

    /**
     * The async quotes api names its add-ons zeroDepreciationCover, roadsideAssistanceCover and
     * so on, while arrow-head sends and reads the fetch lead api flags (isZeroDep, isRsaCover).
     * Renaming here covers the api response and the cached snapshot at once, because every path
     * - sync, pre-call and the consumer top-up - caches what formatQuotesResponse produced.
     * An add-on missing from the map keeps the name the quotes api gave it.
     */
    private mapAddOnKeys(addOns: any): Record<string, any> {
        if (ValidationUtility.isEmpty(addOns) || typeof addOns !== "object" || Array.isArray(addOns)) {
            return {};
        }
        const addOnKeyMap = Constants.ADVANCED_BOT_QUOTES_RESPONSE_ADDON_KEY_MAP ?? {};
        return Object.entries(addOns).reduce((mappedAddOns, [addOnKey, addOn]) => {
            mappedAddOns[addOnKeyMap[addOnKey] ?? addOnKey] = addOn;
            return mappedAddOns;
        }, {} as Record<string, any>);
    }

    /**
     * A single quote, or an all-equal set, has no spread to normalise against. Clamped to [0,1]
     * so a value outside the range can never push a component negative or above its weight.
     */
    private normalise(value: number, min: number, max: number): number {
        if (!Number.isFinite(min) || !Number.isFinite(max) || max === min) {
            return 0;
        }
        return Math.min(1, Math.max(0, (value - min) / (max - min)));
    }

    /**
     * Guards a poll cap coming from the S3 managed constants file. A missing, non numeric or
     * non positive value falls back to the hardcoded default rather than disabling the cap.
     */
    private toPositiveInt(value: any, fallback: number): number {
        const parsed = Number(value);
        return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
    }

    private toNumber(value: any): number {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
    }

    /**
     * Drops the skipped insurers' quotes and returns what is left best score first; the cached
     * copy always stays unfiltered.
     *
     * Sorting on the way out rather than before caching means a snapshot written by an earlier
     * deploy is ordered too. The array is copied first because the unfiltered branch hands back
     * the caller's own array, which an in place sort would reorder underneath them.
     */
    private buildResponse(quotesData: IAdvancedBotQuotesData, skipInsurers: number[]): IAdvancedBotQuotesResponse {
        const filteredQuotes =
            skipInsurers.length > 0
                ? (quotesData?.quotes ?? []).filter((quote) => !skipInsurers.includes(Number(quote?.insurerId)))
                : quotesData?.quotes ?? [];

        const quotes = [...filteredQuotes].sort((a, b) => this.toNumber(b?.score) - this.toNumber(a?.score));

        return {
            success: true,
            data: {
                ...quotesData,
                quotes,
            },
        };
    }

    async getCachedQuotes(
        uniqId: string,
        effectiveIdv: string | number,
        addons: string[],
        isPrevPolicyClaimed = 0,
    ): Promise<IAdvancedBotQuotesData | null> {
        try {
            const cachedQuotes: any = await this.redisCacheService.get(
                this.getCacheKey(uniqId, effectiveIdv, addons, isPrevPolicyClaimed),
            );
            if (ValidationUtility.isEmpty(cachedQuotes)) {
                return null;
            }
            return cachedQuotes;
        } catch (err) {
            this.logger.error("MotorAdvancedBotQuotesService ~ getCachedQuotes ~ err:", { uniqId, err });
            return null;
        }
    }

    async cacheQuotes(
        uniqId: string,
        effectiveIdv: string | number,
        addons: string[],
        quotesData: IAdvancedBotQuotesData,
        isPrevPolicyClaimed = 0,
    ): Promise<void> {
        try {
            const cacheKey = this.getCacheKey(uniqId, effectiveIdv, addons, isPrevPolicyClaimed);
            await this.redisCacheService.set(cacheKey, quotesData, this.config.CACHE_TTL_SEC);
            this.logger.info("MotorAdvancedBotQuotesService ~ cacheQuotes ~ cached:", {
                uniqId,
                cacheKey,
                ttl: this.config.CACHE_TTL_SEC,
            });
        } catch (err) {
            // A cache write failure must not fail the api - the next hit just re-fetches.
            this.logger.error("MotorAdvancedBotQuotesService ~ cacheQuotes ~ err:", { uniqId, err });
        }
    }

    /** The api and consumer use this same normalized request identity. */
    getCacheKey(
        uniqId: string,
        effectiveIdv: string | number,
        addons: string[],
        isPrevPolicyClaimed = 0,
    ): string {
        const parsedIdv = Number(effectiveIdv);
        const normalizedIdv = Number.isFinite(parsedIdv) && parsedIdv > 0 ? parsedIdv : 0;
        const normalizedAddons = Array.from(
            new Set((addons ?? []).map((addon) => String(addon).trim()).filter(Boolean)),
        ).sort();
        const addonsKey = normalizedAddons.length > 0 ? normalizedAddons.join(",") : "none";
        const claimStatus = isPrevPolicyClaimed === 1 ? 1 : 0;
        return `${this.config.CACHE_KEY_PREFIX}_${uniqId}_${normalizedIdv}_${addonsKey}_claimed_${claimStatus}`;
    }

    private async publishQuotesEvent(message: IAdvancedBotQuotesQueueMsg): Promise<void> {
        try {
            await this.rabbitMqClient.producer(
                Constants.QUEUE_CONFIG.motorAdvancedBotQuotesExchange,
                Constants.QUEUE_CONFIG.motorAdvancedBotQuotesRoutingKey,
                message,
            );
            this.logger.info("MotorAdvancedBotQuotesService ~ publishQuotesEvent ~ queued:", {
                uniqId: message.uniq_id,
            });
        } catch (err) {
            // The api still returns the incomplete quotes; only the background top-up is lost.
            this.logger.error("MotorAdvancedBotQuotesService ~ publishQuotesEvent ~ err:", {
                uniqId: message.uniq_id,
                err,
            });
        }
    }

    private async getMotorLead(uniqId: string) {
        if (!isValidObjectId(uniqId)) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MABQS004", MessageConstants.NO_DATA_FOUND, "Invalid uniq_id"),
            );
        }
        const lead = await this.motorLeadRepository.findOne({ _id: uniqId });
        if (ValidationUtility.isEmpty(lead)) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MABQS005",
                    MessageConstants.NO_DATA_FOUND,
                    `No motor lead found for uniq_id ${uniqId}`,
                ),
            );
        }
        return lead;
    }

    resolveVehicleCategory(lead: any): string {
        const vehicleCategory = String(lead?.vehicle_category ?? "")
            .trim()
            .toLowerCase();
        return Constants.ADVANCED_BOT_QUOTES_VEHICLE_CATEGORY_MAP[vehicleCategory] ?? "fw";
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
