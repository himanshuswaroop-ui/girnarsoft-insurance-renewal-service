import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { RedisCacheService } from "src/lib/redis.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import { CustomerPolicyDetailsDto } from "../dto/customerPolicyDetails.dto";
import { Constants } from "src/config/constants/constants";
import { MotorLeadRepository } from "../repositories/motorLead.repository";

@Injectable()
export class B2bMotorRenewalCustomerPolicyDetailsService {
    constructor(
        private readonly itmsPmsAPIService: ItmsPmsAPIService,
        private readonly redisCacheService: RedisCacheService,
        private readonly motorLeadRepository: MotorLeadRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getCustomerPolicyDetails(reqParams: CustomerPolicyDetailsDto, leadId = "") {
        try {
            const redisKey = this.generateRedisKey(reqParams.prev_request_id, reqParams.registration_number);

            // Check Redis first for cached data
            const cachedData = await this.redisCacheService.get(redisKey);
            if (!ValidationUtility.isEmpty(cachedData)) {
                this.logger.info(
                    "B2bMotorRenewalCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ serving from Redis cache",
                    {
                        redisKey,
                        hasData: !!cachedData,
                    },
                );
                return Promise.resolve(cachedData);
            }
            this.logger.info(
                "B2bMotorRenewalCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ cache miss, calling API",
                {
                    redisKey,
                    reqParams,
                },
            );

            let result: any;
            let engineChasisResult: any; // Store result for engine/chasis case to use in offline call
            // Check if registration number is valid (length > 4)
            if (reqParams.registration_number && reqParams.registration_number.length > 4) {
                this.logger.info(
                    "B2bMotorRenewalCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ using registration number",
                    {
                        registration_number: reqParams.registration_number,
                    },
                );

                // Call API with registration number using default policyMedium = "online"
                result = await this.itmsPmsAPIService.getMotorPolicylist(
                    Constants.MODULE_NAMES.MOTOR_LEAD,
                    { registrationNumber: reqParams.registration_number },
                    leadId,
                    Constants.POLICY_MEDIUM.ONLINE,
                );
            } else if (reqParams.prev_request_id) {
                this.logger.info(
                    "B2bMotorRenewalCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ using prev_request_id",
                    {
                        prev_request_id: reqParams.prev_request_id,
                    },
                );

                // First call to get policy details with policyId using default policyMedium = "online"
                const policyDetails = await this.itmsPmsAPIService.getMotorPolicylist(
                    Constants.MODULE_NAMES.MOTOR_LEAD,
                    { requestedId: reqParams.prev_request_id },
                    leadId,
                    Constants.POLICY_MEDIUM.ONLINE,
                );

                if (policyDetails && policyDetails.length > 0) {
                    const policy = policyDetails[0];
                    const engineNo = policy?.engineNo;
                    const chasisNo = policy?.chassisNo;

                    if (engineNo && chasisNo && engineNo !== "0" && chasisNo !== "0") {
                        this.logger.info(
                            "B2bMotorRenewalCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ calling with engine and chasis",
                            {
                                engineNo,
                                chasisNo,
                            },
                        );

                        // Second call with engine and chasis number using default policyMedium = "online"
                        result = await this.itmsPmsAPIService.getMotorPolicylist(
                            Constants.MODULE_NAMES.MOTOR_LEAD,
                            { engineNo, chasisNo },
                            leadId,
                            Constants.POLICY_MEDIUM.ONLINE,
                        );

                        engineChasisResult = { engineNo, chasisNo };
                    } else {
                        // Return the first result if no valid engine/chasis
                        result = policyDetails;
                    }
                } else {
                    return Promise.reject(
                        ResponseFormatter.getFormattedError(
                            "B2BMCPD001",
                            MessageConstants.INVALID_RESPONSE,
                            "No policy details found for the given request ID",
                        ),
                    );
                }
            } else {
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "B2BMCPD002",
                        MessageConstants.INVALID_REQUEST,
                        "Either registration_number or prev_request_id must be provided",
                    ),
                );
            }

            if (result && Array.isArray(result)) {
                result = result.filter((item: any) => item.statusId === 84);

                result = result.map((item: any) => {
                    if (item.policyType) {
                        item.policyType = Constants.POLICY_TYPE_MAPPING[item.policyType] || item.policyType;
                    }
                    return item;
                });

                const offlineCount = result.filter((item: any) => item.policyMedium === "offline").length;

                // Keep only online policies in the original result
                result = result.filter((item: any) => item.policyMedium !== "offline");

                // If there were offline policies, make another call with policyMedium = "offline"
                if (offlineCount > 0) {
                    try {
                        let offlineResult: any;

                        if (reqParams.registration_number && reqParams.registration_number.length > 4) {
                            offlineResult = await this.itmsPmsAPIService.getMotorPolicylist(
                                Constants.MODULE_NAMES.MOTOR_LEAD,
                                { registrationNumber: reqParams.registration_number },
                                leadId,
                                Constants.POLICY_MEDIUM.OFFLINE,
                            );
                        } else if (reqParams.prev_request_id) {
                            if (engineChasisResult && engineChasisResult.engineNo && engineChasisResult.chasisNo) {
                                offlineResult = await this.itmsPmsAPIService.getMotorPolicylist(
                                    Constants.MODULE_NAMES.MOTOR_LEAD,
                                    { engineNo: engineChasisResult.engineNo, chasisNo: engineChasisResult.chasisNo },
                                    leadId,
                                    Constants.POLICY_MEDIUM.OFFLINE,
                                );
                            } else {
                                offlineResult = await this.itmsPmsAPIService.getMotorPolicylist(
                                    Constants.MODULE_NAMES.MOTOR_LEAD,
                                    { requestedId: reqParams.prev_request_id },
                                    leadId,
                                    Constants.POLICY_MEDIUM.OFFLINE,
                                );
                            }
                        }

                        // Process offline results if any
                        if (offlineResult && Array.isArray(offlineResult)) {
                            offlineResult = offlineResult.filter((item: any) => item.policyMedium !== "online");
                            offlineResult = offlineResult.filter((item: any) => item.statusId === 84);

                            offlineResult = offlineResult.map((item: any) => {
                                if (item.policyType) {
                                    item.policyType = Constants.POLICY_TYPE_MAPPING[item.policyType] || item.policyType;
                                }
                                return item;
                            });

                            // Merge offline results with online results
                            result = [...result, ...offlineResult];
                        }
                    } catch (offlineError) {
                        this.logger.error(
                            "B2bMotorRenewalCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ error calling offline API:",
                            offlineError.message,
                        );
                        // Continue with online results only if offline call fails
                    }
                }

                // Sort results by policyEndDate in descending order (newest first)
                result = result.sort((a: any, b: any) => {
                    const getValidDate = (item: any) => {
                        if (!item.policyEndDate) return null;
                        const date = new Date(item.policyEndDate);
                        return isNaN(date.getTime()) ? null : date;
                    };

                    const dateA = getValidDate(a);
                    const dateB = getValidDate(b);

                    // Items without valid dates go to the end
                    if (!dateA && !dateB) return 0;
                    if (!dateA) return 1;
                    if (!dateB) return -1;

                    // Sort by date in descending order (newest first)
                    return dateB.getTime() - dateA.getTime();
                });
            }

            // Store result in Redis with the combined key
            if (result && !ValidationUtility.isEmpty(result)) {
                await this.storeResultInRedis(redisKey, result);
            }

            return Promise.resolve(result);
        } catch (err) {
            this.logger.error("B2bMotorRenewalCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("B2BMCPD003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private generateRedisKey(requestId?: string, registrationNumber?: string): string {
        let keyString = "";

        if (requestId && registrationNumber) {
            keyString = `${requestId}_${registrationNumber}`;
        } else if (requestId) {
            keyString = requestId;
        } else if (registrationNumber) {
            keyString = registrationNumber;
        } else {
            keyString = "default";
        }

        // return keyString;
        // Use the existing Redis key generation utility
        return this.redisCacheService.generateRedisKey(keyString, "customer_policy_details");
    }

    private async storeResultInRedis(redisKey: string, data: any) {
        try {
            // Store in Redis with 30 days TTL (2592000 seconds)
            const stored = await this.redisCacheService.set(redisKey, data, 2592000);

            if (stored) {
                this.logger.info(
                    "B2bMotorRenewalCustomerPolicyDetailsService ~ storeResultInRedis ~ successfully stored in Redis",
                    {
                        redisKey,
                        dataLength: Array.isArray(data) ? data.length : 1,
                    },
                );
            } else {
                this.logger.warn(
                    "B2bMotorRenewalCustomerPolicyDetailsService ~ storeResultInRedis ~ failed to store in Redis",
                    {
                        redisKey,
                    },
                );
            }
        } catch (err) {
            this.logger.error(
                "B2bMotorRenewalCustomerPolicyDetailsService ~ storeResultInRedis ~ Redis storage error:",
                {
                    redisKey,
                    error: err.message,
                },
            );
            // Don't fail the main request if Redis storage fails
        }
    }
}
