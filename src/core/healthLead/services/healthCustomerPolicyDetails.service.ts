import { Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { TblInsHealthVisits } from "src/sql/entities/TblInsHealthVisits";
import { TblInsHealthVisitsCommunication } from "src/sql/entities/TblInsHealthVisitsCommunication";
import { HealthCustomerPolicyDetailsDto } from "../dto/healthCustomerPolicyDetails.dto";
import moment = require("moment-timezone");
import { RedisCacheService } from "src/lib/redis.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";

@Injectable()
export class HealthCustomerPolicyDetailsService {
    constructor(
        @InjectRepository(TblInsHealthVisits)
        private readonly tblInsHealthVisits: Repository<TblInsHealthVisits>,
        @InjectRepository(TblInsHealthVisitsCommunication)
        private readonly tblInsHealthVisitsCommunication: Repository<TblInsHealthVisitsCommunication>,
        private readonly redisCacheService: RedisCacheService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getCustomerPolicyDetails(query: HealthCustomerPolicyDetailsDto) {
        try {
            const { itms_ticket_id } = query;
            const redisKey = this.generateRedisKey(itms_ticket_id.toString());

            // Check Redis first for cached data
            const cachedData = await this.redisCacheService.get(redisKey);
            if (!ValidationUtility.isEmpty(cachedData)) {
                this.logger.info(
                    "HealthCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ serving from Redis cache",
                    {
                        redisKey,
                        hasData: !!cachedData,
                    },
                );
                return Promise.resolve(cachedData);
            }
            this.logger.info(
                "HealthCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ cache miss, querying database",
                {
                    redisKey,
                    itms_ticket_id,
                },
            );

            const result: any[] = [];
            let currentTicketId = itms_ticket_id;
            let iterationCount = 0;
            const maxIterations = 5;

            while (iterationCount < maxIterations && currentTicketId !== null) {
                // Get main policy details
                const queryResult = await this.tblInsHealthVisits
                    .createQueryBuilder("visits")
                    .leftJoin(
                        TblInsHealthVisitsCommunication,
                        "communication",
                        "communication.ticket_id = visits.ticket_id",
                    )
                    .select([
                        "visits.ticketId as requestId",
                        "visits.preRequestId as preRequestId",
                        "visits.policyStartDate as policyStartDate",
                        "visits.policyEndDate as policyEndDate",
                        "visits.sumAssured as sumAssured",
                        "visits.insurerName as insurerName",
                        "visits.planName as planName",
                        "visits.planType as planType",
                        "visits.policyTerm as policy_tenure",
                        "visits.policyType as policyType",
                        "visits.premiumAmount as new_premium",
                        "visits.members as members",
                        "visits.maxAge as eldest_member_age",
                        "communication.city as city",
                        "communication.state as state",
                        "communication.pincode as pincode",
                    ])
                    .where("visits.ticket_id = :ticketId AND visits.isLatest = 1", { ticketId: currentTicketId })
                    .getRawOne();

                if (queryResult) {
                    // Get insured members for this ticket
                    const insuredMembers = await this.tblInsHealthVisits.query(
                        `
                        SELECT relationship 
                        FROM tbl_ins_health_visit_insured 
                        WHERE ticket_id = ?
                    `,
                        [currentTicketId],
                    );

                    // Format dates using moment
                    const formattedResult = {
                        ...queryResult,
                        policyStartDate: queryResult.policyStartDate
                            ? moment(queryResult.policyStartDate).format("DD/MM/YY")
                            : null,
                        policyEndDate: queryResult.policyEndDate
                            ? moment(queryResult.policyEndDate).format("DD/MM/YY")
                            : null,
                        membersArray: insuredMembers.map((member) => member.relationship),
                    };

                    result.push(formattedResult);

                    // Update currentTicketId to preRequestId for next iteration
                    currentTicketId = queryResult.preRequestId;
                } else {
                    this.logger.warn(
                        `HealthCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ no data found for ticket ${currentTicketId}`,
                    );
                    break;
                }

                iterationCount++;
            }

            const response = {
                status: 200,
                message: "success",
                data: result,
            };

            // Store result in Redis with 30 days TTL
            if (result && !ValidationUtility.isEmpty(result)) {
                await this.storeResultInRedis(redisKey, response);
            }

            return response;
        } catch (err) {
            this.logger.error("HealthCustomerPolicyDetailsService ~ getCustomerPolicyDetails ~ error", err);
            return Promise.reject(err);
        }
    }

    private generateRedisKey(itmsTicketId: string): string {
        // Use the existing Redis key generation utility
        return this.redisCacheService.generateRedisKey(itmsTicketId, "health_customer_policy_details");
    }

    private async storeResultInRedis(redisKey: string, data: any) {
        try {
            // Store in Redis with 30 days TTL (2592000 seconds)
            const stored = await this.redisCacheService.set(redisKey, data, 2592000);

            if (stored) {
                this.logger.info(
                    "HealthCustomerPolicyDetailsService ~ storeResultInRedis ~ successfully stored in Redis",
                    {
                        redisKey,
                        dataLength: Array.isArray(data.data) ? data.data.length : 1,
                    },
                );
            } else {
                this.logger.warn("HealthCustomerPolicyDetailsService ~ storeResultInRedis ~ failed to store in Redis", {
                    redisKey,
                });
            }
        } catch (err) {
            this.logger.error("HealthCustomerPolicyDetailsService ~ storeResultInRedis ~ Redis storage error:", {
                redisKey,
                error: err.message,
            });
            // Don't fail the main request if Redis storage fails
        }
    }
}
