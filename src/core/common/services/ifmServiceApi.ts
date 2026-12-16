import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { IGetActionLinkPosQuery } from "src/core/singleClick/interfaces/singleClick.interface";
import moment = require("moment-timezone");

@Injectable()
export class IfmServiceApi {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly ifmService = Constants.THIRD_PARTY_SERVICE_URL.IFM_ORCHESTRATE_SERVICE;

    /**
     * Calls the IFM orchestrate rules-by-request API for a TP automation case.
     * Returns the API response on success, or null on any failure so the caller
     * can safely fall back to the default TP behaviour.
     */
    async getTpAutomationRules(
        moduleName: string,
        query: IGetActionLinkPosQuery,
        leadDetails: any,
        leadId: string,
        insurerIds: string[],
    ): Promise<any> {
        try {
            const queryParams =
                "?txnType=payout&domainId=motor&start=0&limit=1000&displayOtherCategoryRules=false&categoryCode=total%2Caddendum%2Cdeviation&filter=Booking%20%3A%20Online&isToggle=true";

            const body = this.prepareTpAutomationRulesBody(query, leadDetails, insurerIds);

            const url = this.ifmService.BASE_URL + this.ifmService.SERVICE.RULES_BY_REQUEST.URL + queryParams;

            const params: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.ifmService.SERVICE.RULES_BY_REQUEST.API_NAME,
                leadId,
                url,
                body,
                headers: this.ifmService.HEADERS,
                moduleName,
            };

            return await this.thirdPartyUtility.post2(params);
        } catch (e) {
            this.logger.error("IfmServiceApi ~ getTpAutomationRules ~ err:", e);
            return null;
        }
    }

    /**
     * Extracts the highest-point insurer id from the IFM rules-by-request response.
     * The API returns rules already sorted by TP (descending), so the first item
     * in data[] is the highest-point insurer. Returns null when the response is
     * empty or malformed so the caller can fall back to the default TP behaviour.
     */
    getHighestPointInsurerId(rulesResponse: any): string | null {
        const rules = rulesResponse?.data?.body?.data;

        if (!Array.isArray(rules) || !rules.length) {
            return null;
        }

        return rules[0]?.insurerIds?.[0] ?? null;
    }

    /**
     * Builds the request body for the IFM orchestrate rules-by-request API.
     */
    prepareTpAutomationRulesBody(query: IGetActionLinkPosQuery, leadDetails: any, insurerIds: string[]) {
        const startMoment = moment.tz("Asia/Kolkata");
        const startDate = startMoment.toISOString();
        const endDate = startMoment.clone().add(24, "hours").toISOString();

        const registrationDate = leadDetails?.lead?.registration_date_ymd;
        const vehicleAge = registrationDate
            ? `${moment.tz("Asia/Kolkata").diff(moment(registrationDate, "YYYY-MM-DD"), "years")}`
            : "";

        return {
            channelTypeId: query?.channel_partner_type,
            channelSubTypeId: query?.channel_partner_sub_type,
            startDate,
            endDate,
            insurerIds,
            policyType: "2",
            vehicleType: `${leadDetails?.lead?.vehicle_category}`,
            showHistoricData: false,
            makeHierarchy: `${leadDetails?.lead?.central_make_id}`,
            modelHierarchy: `${leadDetails?.lead?.central_model_id}`,
            vehicleCC: `${leadDetails?.lead?.cc}`,
            caseType: "3",
            ownerType: `${leadDetails?.proposal?.owner_type}`,
            years: vehicleAge,
            fuelType: leadDetails?.lead?.fuel_type,
            rtoCode: [leadDetails?.lead?.rto_code],
            gcdCode: leadDetails?.lead?.gcdCode,
            isDownload: false,
            posRoleId: query?.pos_role_id,
            agentPool: "44",
        };
    }
}
