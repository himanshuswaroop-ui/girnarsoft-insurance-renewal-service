/**
 * Shapes used by the advanced bot (arrow-head) quotes flow.
 */

/** A single quote as returned by the quotes api. */
export interface IAdvancedBotQuote {
    score: number;
    policyCaseType: string;
    insurerId: number;
    insurerName: string;
    policyTenure: number;
    odTenure: number;
    tpTenure: number;
    planId: number;
    planName: string;
    isBasicPlan: boolean;
    idv: number;
    secondYearIdv: number;
    thirdYearIdv: number;
    minIdv: number;
    maxIdv: number;
    basicODPremium: number;
    basicTPPremium: number;
    finalODPremium: number;
    finalTPPremium: number;
    finalAddOnPremium: number;
    finalPremium: number;
    policyStartDate: string;
    policyEndDate: string;
    odPolicyStartDate: string;
    odPolicyEndDate: string;
    tpPolicyStartDate: string;
    tpPolicyEndDate: string;
    addOns: Record<string, any>;
}

/** `data` of the quotes api response. */
export interface IAdvancedBotQuotesData {
    uniq_id: string;
    minIdv: number;
    maxIdv: number;
    recommendedIdv: number;
    quoteResponseCompleted: boolean;
    quotes: IAdvancedBotQuote[];
}

/** Full quotes api response body. */
export interface IAdvancedBotQuotesResponse {
    success: boolean;
    data: IAdvancedBotQuotesData;
}

/** Message published on the advanced bot quotes queue. */
export interface IAdvancedBotQuotesQueueMsg {
    uniq_id: string;
    vehicleCategory: string;
    asyncQuotesRequest: Record<string, any>;
    /** reqBody add-ons: what was quoted for, and part of the cache key identity. */
    addons: string[];
    /** The lead's pyp parsed add-ons, so the top-up scores exactly as the api did. */
    scoringAddons?: string[];
}

/**
 * One insurer's entry in the ADVANCED_BOT_QUOTES_INSURER_SCORE_DATA config doc, keyed by
 * insurerId. Feeds csr_score only - garage counts are rto specific and come from the garage
 * count api instead, cached in redis.
 */
export interface IInsurerScoreConfigEntry {
    csr: number;
}

/** Result of one polling run against the async quotes api. */
export interface IAsyncQuotesPollResult {
    asyncQuotesData: any;
    quoteResponseCompleted: boolean;
    attempts: number;
}
