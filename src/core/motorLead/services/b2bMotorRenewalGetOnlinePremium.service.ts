import { Inject, Injectable } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { MotorQuotesMiddlewareService } from "src/core/common/services/motorQuotesMiddlewareService";
import { Constants } from "src/config/constants/constants";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { RedisCacheService } from "src/lib/redis.lib";

@Injectable()
export class B2bMotorRenewalGetOnlinePremiumService {
    constructor(
        private readonly motorLmwApiService: MotorLmwApiService,
        private readonly motorQuoteMiddlewareService: MotorQuotesMiddlewareService,
        private readonly redisCacheService: RedisCacheService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getOnlinePremium(leadId: string) {
        try {
            const redisKey = this.generateRedisKey(leadId);

            // Check Redis first for cached data
            const cachedData = await this.redisCacheService.get(redisKey);
            if (!ValidationUtility.isEmpty(cachedData)) {
                this.logger.info(
                    "B2bMotorRenewalGetOnlinePremiumService ~ getOnlinePremium ~ serving from Redis cache",
                    {
                        redisKey,
                        hasData: !!cachedData,
                    },
                );
                return Promise.resolve(cachedData);
            }
            this.logger.info("B2bMotorRenewalGetOnlinePremiumService ~ getOnlinePremium ~ cache miss, calling API", {
                redisKey,
                leadId,
            });

            // Default reqMedium is POS for B2B
            const reqMedium = "POS";

            const leadDetails = await this.motorLmwApiService.getMotorLeadDetails(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                leadId,
                reqMedium,
            );
            if (ValidationUtility.isEmpty(leadDetails)) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("B2BMLS001", MessageConstants.LMW_FAILED_RESPONSE),
                );
            }

            // Calculate only for claimNotTakenResponse (false)
            const claimNotTakenResponse = await this.motorQuoteMiddlewareService.getRenewalQuoteOnly(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                leadDetails,
                leadId,
                false, // claimNotTaken = false
                reqMedium,
            );

            const premiumResponse = {
                premium: "",
            };

            if (claimNotTakenResponse && claimNotTakenResponse.length > 0) {
                premiumResponse.premium = claimNotTakenResponse[0]?.finalPremium || "";
            }

            const result = {
                status: 200,
                premiumResponse,
            };

            if (ValidationUtility.isEmpty(result.premiumResponse.premium)) {
                return result;
            }

            this.logger.debug(
                "B2bMotorRenewalGetOnlinePremiumService ~ getOnlinePremium ~ premiumResponse:",
                premiumResponse,
            );

            // Store result in Redis with 7 days TTL (only valid premiums reach here)
            if (result && !ValidationUtility.isEmpty(result)) {
                await this.storeResultInRedis(redisKey, result);
            }

            return Promise.resolve(result);
        } catch (err) {
            this.logger.error("B2bMotorRenewalGetOnlinePremiumService ~ getOnlinePremium ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("B2BMLS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private generateRedisKey(leadId: string): string {
        // Use the existing Redis key generation utility
        return this.redisCacheService.generateRedisKey(leadId, "online_premium");
    }

    private async storeResultInRedis(redisKey: string, data: any) {
        try {
            // Store in Redis with 7 days TTL
            const stored = await this.redisCacheService.set(redisKey, data, 604800);

            if (stored) {
                this.logger.info(
                    "B2bMotorRenewalGetOnlinePremiumService ~ storeResultInRedis ~ successfully stored in Redis",
                    {
                        redisKey,
                        dataLength: Array.isArray(data) ? data.length : 1,
                    },
                );
            } else {
                this.logger.warn(
                    "B2bMotorRenewalGetOnlinePremiumService ~ storeResultInRedis ~ failed to store in Redis",
                    {
                        redisKey,
                    },
                );
            }
        } catch (err) {
            this.logger.error("B2bMotorRenewalGetOnlinePremiumService ~ storeResultInRedis ~ Redis storage error:", {
                redisKey,
                error: err.message,
            });
            // Don't fail the main request if Redis storage fails
        }
    }
}
