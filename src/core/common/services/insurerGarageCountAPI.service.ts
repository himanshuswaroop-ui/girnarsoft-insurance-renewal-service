import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyGetDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { RedisCacheService } from "src/lib/redis.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";

/**
 * Per insurer cashless garage counts for one rto + vehicle category, feeding garage_score.
 *
 * Cache aside on redis with a 1 hour ttl. The key is the rto plus the vehicle category since
 * the counts vary by both, and deliberately not the lead - every lead in the same rto shares
 * the same counts, so the cache warms quickly.
 */
@Injectable()
export class InsurerGarageCountAPIService {
    private readonly service = Constants.THIRD_PARTY_SERVICE_URL.GARAGE_COUNT_SERVICE;
    private readonly config = Constants.ADVANCED_BOT_QUOTES;

    constructor(
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLogService: ThirdPartyApiLogService,
        private readonly redisCacheService: RedisCacheService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    /**
     * @param rtoCode          lead's rto, eg "GJ18"
     * @param vehicleCategory  quotes url segment, "fw" or "tw" - mapped to the car/bike param
     * @returns insurerId -> cashless garage count. Empty on any failure: garage_score carries a
     *          0.05 weight, so it must never fail the quotes api.
     */
    public async getInsurerCityGarageCount(
        rtoCode: string,
        vehicleCategory: string,
        leadId = "",
    ): Promise<Record<string, number>> {
        if (ValidationUtility.isEmpty(rtoCode)) {
            this.logger.warn("InsurerGarageCountAPIService ~ getInsurerCityGarageCount ~ missing rtoCode:", { leadId });
            return {};
        }

        const vehicleParam = Constants.ADVANCED_BOT_QUOTES_GARAGE_VEHICLE_PARAM[vehicleCategory] ?? "car";
        // Plain readable key, not generateRedisKey: that helper md5s its input, which is only
        // worth it for long or arbitrary key material. These segments are short and fixed
        // charset, and a readable key can be inspected or dropped by hand in redis-cli.
        const cacheKey = `${this.config.GARAGE_COUNT_CACHE_KEY_PREFIX}_${rtoCode}_${vehicleParam}`;

        const cached: any = await this.redisCacheService.get(cacheKey);
        // Wrapped on write so a legitimately empty rto stays cached instead of being refetched
        // on every quote - RedisCacheService.get() returns {} for a miss.
        if (!ValidationUtility.isEmpty(cached) && cached.garageCounts) {
            return cached.garageCounts;
        }

        try {
            const requestParams: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.service.SERVICE.INSURER_CITY_GARAGE_COUNT.API_NAME,
                url: this.service.BASE_URL + this.service.SERVICE.INSURER_CITY_GARAGE_COUNT.URL,
                body: { rto_code: rtoCode, vehicle_category: vehicleParam },
                leadId: String(leadId),
                moduleName: Constants.MODULE_NAMES.ADVANCED_BOT_QUOTES,
            };

            const response = await this.thirdPartyUtility.get2(requestParams);
            const garageCounts = this.formatGarageCounts(response?.data?.insurerCityGarageCount);

            await this.redisCacheService.set(cacheKey, { garageCounts }, this.config.GARAGE_COUNT_CACHE_TTL_SEC);
            this.logger.info("InsurerGarageCountAPIService ~ getInsurerCityGarageCount ~ fetched:", {
                rtoCode,
                vehicleParam,
                insurers: Object.keys(garageCounts).length,
            });
            return garageCounts;
        } catch (err) {
            this.logger.error("InsurerGarageCountAPIService ~ getInsurerCityGarageCount ~ err:", {
                rtoCode,
                vehicleParam,
                err,
            });
            return {};
        }
    }

    /** `{ "2": { count: 14, claim_ratio: "" } }` -> `{ "2": 14 }`. claim_ratio is always blank
     *  on this api, so csr keeps coming from the insurer master. */
    private formatGarageCounts(insurerCityGarageCount: any): Record<string, number> {
        if (ValidationUtility.isEmpty(insurerCityGarageCount) || typeof insurerCityGarageCount !== "object") {
            return {};
        }

        const garageCounts: Record<string, number> = {};
        for (const [insurerId, garageData] of Object.entries(insurerCityGarageCount)) {
            const count = Number((garageData as any)?.count);
            if (Number.isFinite(count) && count >= 0) {
                garageCounts[String(insurerId)] = count;
            }
        }
        return garageCounts;
    }
}
