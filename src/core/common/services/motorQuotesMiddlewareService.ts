import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { Logger } from "winston";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import moment from "moment-timezone";
import { ValidationUtility } from "src/lib/validationUtility.lib";

@Injectable()
export class MotorQuotesMiddlewareService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.SERVICE;
    private readonly apiKey = Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.API_KEY;

    public async getRenewalQuoteOnly(
        moduleName: string,
        leadDetails: any,
        leadId: string,
        claimTaken: boolean,
        reqMedium: string,
    ) {
        try {
            const filters = `?request_source=${reqMedium}`;
            const vehicleCategory = Constants.VEHICLE_TYPE_MAPPINGS[`${leadDetails.lead.vehicle_category}`];

            const url = `${this.baseUrl}${Constants.PRODUCT_TYPE_MAPPING.motor}/${vehicleCategory}${this.tpServices.ASYNC_QUOTES.URL}${filters}`;
            // url += this.tpServices.ASYNC_QUOTES.URL + filters;
            const body = this.prepareAsyncQuotesApiBody(leadDetails, leadId, claimTaken);

            const params: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.ASYNC_QUOTES.API_NAME,
                leadId,
                url: `${this.baseUrl}${Constants.PRODUCT_TYPE_MAPPING.motor}/${vehicleCategory}${this.tpServices.ASYNC_QUOTES.URL}${filters}`,
                body,
                moduleName,
            };

            const asyncQuotesResponse = await this.thirdPartyUtility.post2(params);
            if (ValidationUtility.issetNested(asyncQuotesResponse, "data", "quotes")) {
                return asyncQuotesResponse.data.quotes;
            }
            throw ResponseFormatter.getFormattedError("MQMS003", MessageConstants.BROKERAGE_PREMIUM_API_FAILED);
        } catch (err) {
            this.logger.error(" MotorQuotesMiddlewareService ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MQMS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    /**
     * Hits /getAsyncQuotes once and returns the whole `data` node (not just `quotes`), so
     * callers can read `quoteResponseCompleted` and the idv range alongside the quotes.
     *
     * Deliberately NOT the ASYNC_QUOTES constant used by getRenewalQuoteOnly below: that one
     * points at /getRenewalQuoteOnly, which returns the previous insurer's quote only. The
     * advanced bot score compares insurers against each other, so it needs all of them.
     */
    public async getAsyncQuotesData(
        moduleName: string,
        asyncQuotesRequest: Record<string, any>,
        leadId: string,
        vehicleCategory: string,
        reqMedium = "POS",
    ) {
        try {
            const filters = `?request_source=${reqMedium}`;
            const url = `${this.baseUrl}${Constants.PRODUCT_TYPE_MAPPING.motor}/${vehicleCategory}${this.tpServices.ADVANCED_BOT_ASYNC_QUOTES.URL}${filters}`;

            const params: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.ADVANCED_BOT_ASYNC_QUOTES.API_NAME,
                leadId,
                url,
                body: asyncQuotesRequest,
                moduleName,
            };

            const asyncQuotesResponse = await this.thirdPartyUtility.post2(params);
            if (ValidationUtility.issetNested(asyncQuotesResponse, "data")) {
                return Promise.resolve(asyncQuotesResponse.data);
            }
            throw ResponseFormatter.getFormattedError("MQMS005", MessageConstants.BROKERAGE_PREMIUM_API_FAILED);
        } catch (err) {
            this.logger.error("MotorQuotesMiddlewareService ~ getAsyncQuotesData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MQMS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    /**
     * Builds the async quotes request body from a motor_leads document (instead of the LMW
     * lead details used by getRenewalQuoteOnly). `addons` flags are appended verbatim as
     * `<flag>: 1` - arrow-head sends the exact keys the quotes api expects.
     */
    public prepareAsyncQuotesBodyFromMotorLead(
        lead: any,
        options: { addons?: string[]; idv?: number; isPrevPolicyClaimed?: number } = {},
    ): Record<string, any> {
        try {
            const leadFilters = this.parseLeadFilters(lead?.filters);
            // The advanced-bot request is the sole source of claim status. An omitted flag means
            // no claim; pyp_year_claim_taken on the lead must not override that API contract.
            const claimTaken = options?.isPrevPolicyClaimed === 1;
            const ncbPercent = lead?.parsed_prev_ncb_percent ?? lead?.prev_ncb_percent;

            const asyncQuotesBody: Record<string, any> = {
                leadId: String(lead?.lmw_mongo_id ?? ""),
                apiKey: this.apiKey,
                source: lead?.source,
                subSource: lead?.sub_source,
                // Same precedence the rest of the service uses for the policy type being quoted
                // (see b2cLostRenewals + motorLeadLMW): the renewal type wins, then whatever the
                // lead's filters carry, and only then last year's type as a floor.
                policyType: lead?.renewal_policy_type || leadFilters?.policyType || lead?.prev_policy_type,
                businessType: lead?.lead_type,
                customerType: lead?.customer_type || "I",
                isRenewal: Constants.IS_Renewal,
                policyNo: lead?.prev_policy_number ?? "",
                registrationNo: lead?.registration_number,
                idv: String(options?.idv > 0 ? options.idv : Math.round((lead?.prev_idv ?? 0) * 0.9)),
                rtoCode: lead?.rto_code,
                variantId: lead?.central_version_id,
                registrationDate: lead?.registration_date ? moment(lead.registration_date).format("YYYY-MM-DD") : "",
                manufactureDate: lead?.manufacturing_date ? moment(lead.manufacturing_date).format("YYYY-MM-DD") : "",
                versionId: lead?.central_version_id,
                dealerId: lead?.dealer_id,
                isLpgCngKit: leadFilters?.isLpgCngKit ?? "0",
                kitType: leadFilters?.kitType ?? "",
                lpgCngKitValue: leadFilters?.lpgCngKitValue ?? "0",
                prevInsurerId: lead?.previous_insurer_id,
                prevPolicyEndDate: lead?.pyp_end_date ? moment(lead.pyp_end_date).format("YYYY-MM-DD") : "",
                isPrevPolicyClaimed: claimTaken ? 1 : 0,
                prevNcbPercentage: claimTaken ? 0 : Number(ncbPercent ?? 0),
                // Advanced Bot only processes leads whose previous policy has not expired yet.
                isPrevPolicyExpiredBeforeNinetyDays: false,
                passengerCover: Number(leadFilters?.passengerCover ?? 0),
                isAntiTheftDeviceFitted: Number(leadFilters?.isAntiTheftDeviceFitted ?? 0),
                isAaiMember: Number(leadFilters?.isAaiMember ?? 0),
                voluntaryDeductible: leadFilters?.voluntaryDeductible ?? "0",
                sessionId: "",
                prevPolicyType: lead?.prev_policy_type,
                isTppdDiscount: leadFilters?.isTppdDiscount ?? null,
                // Blank on purpose = quote every insurer. The recommender scores quotes against
                // each other and skip_insurers filters the result, so pinning this to the
                // previous insurer (as the renewal-premium flow does) would return one quote and
                // collapse every min/max range to zero spread.
                insurers: "",
                electricalAccessories: "0",
                nonElectricalAccessories: "0",
                medium: "POS"
            };

            for (const addonFlag of options?.addons ?? []) {
                if (!ValidationUtility.isEmpty(addonFlag)) {
                    asyncQuotesBody[addonFlag] = 1;
                }
            }

            return asyncQuotesBody;
        } catch (err) {
            throw ResponseFormatter.getFormattedError("MQMS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }

    /** motor_leads.filters is stored as a JSON string on some leads and as an object on others. */
    private parseLeadFilters(filters: any): Record<string, any> {
        if (ValidationUtility.isEmpty(filters)) {
            return {};
        }
        if (typeof filters === "object") {
            return filters;
        }
        try {
            return JSON.parse(filters) ?? {};
        } catch (err) {
            this.logger.warn("MotorQuotesMiddlewareService ~ parseLeadFilters ~ unparseable filters:", { filters });
            return {};
        }
    }

    private isClaimTaken(pypYearClaimTaken: any): boolean {
        if (ValidationUtility.isEmpty(pypYearClaimTaken)) {
            return false;
        }
        const claimTaken = String(pypYearClaimTaken).trim().toLowerCase();
        return claimTaken === "1" || claimTaken === "yes" || claimTaken === "y" || claimTaken === "true";
    }

    private prepareAsyncQuotesApiBody(leadDetails: any, leadId: string, claimTaken = false) {
        try {
            const asyncQuotesBody = {
                leadId: leadId,
                apiKey: this.apiKey,
                source: leadDetails?.lead?.source,
                subSource: leadDetails?.lead?.sub_source,
                policyType: leadDetails?.lead?.policy_type,
                businessType: leadDetails?.lead?.lead_type,
                customerType: leadDetails?.lead?.customer_type,
                isRenewal: 1,
                policyNo: leadDetails?.lead?.prev_policy_no,
                registrationNo: leadDetails?.proposal?.registration_number,
                idv: leadDetails?.lead?.prev_idv,
                rtoCode: leadDetails?.lead?.rto_code,
                variantId: leadDetails?.lead?.central_version_id,
                registrationDate: leadDetails?.lead?.registration_date
                    ? moment(leadDetails?.lead?.registration_date).format("YYYY-MM-DD")
                    : "",
                manufactureDate: leadDetails?.lead?.manufacturing_date
                    ? moment(leadDetails?.lead?.manufacturing_date).format("YYYY-MM-DD")
                    : "",
                versionId: leadDetails?.lead?.central_version_id,
                dealerId: leadDetails?.lead?.dealer_id,
                isLpgCngKit: leadDetails?.lead?.filters?.isLpgCngKit,
                kitType: leadDetails?.lead?.filters?.kitType,
                lpgCngKitValue: leadDetails?.lead?.filters?.lpgCngKitValue,
                prevInsurerId: leadDetails?.lead?.previous_insurer_id,
                prevPolicyEndDate: leadDetails?.lead?.pyp_end_date_ymd
                    ? moment(leadDetails?.lead?.pyp_end_date_ymd).format("YYYY-MM-DD")
                    : "",
                isPrevPolicyClaimed: claimTaken ? 1 : 0,
                prevNcbPercentage: claimTaken ? 0 : Number(leadDetails?.lead?.prev_ncb_percent),
                isPrevPolicyExpiredBeforeNinetyDays: leadDetails?.lead?.filters?.isPrevPolicyExpiredBeforeNinetyDays,
                passengerCover: Number(leadDetails?.lead?.filters?.passengerCover) ?? 0,
                electricalAccessories: leadDetails?.lead?.selected_quote?.electricalAccessoriesPremium,
                nonElectricalAccessories: leadDetails?.lead?.selected_quote?.nonElectricalAccessoriesPremium,
                voluntaryDeductible: leadDetails?.lead?.filters?.voluntaryDeductible,
                sessionId: leadDetails?.lead?.sessionId ?? "",
                prevPolicyType: leadDetails?.lead?.previous_policy_type,
                policyTenure: leadDetails?.lead?.selected_quote?.policyTenure,
                isTppdDiscount: leadDetails?.lead?.isTppdDiscount ?? null,
                insurers: leadDetails?.lead?.previous_insurer_id,
            };

            return asyncQuotesBody;
        } catch (err) {
            throw ResponseFormatter.getFormattedError("MQMS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }
}
