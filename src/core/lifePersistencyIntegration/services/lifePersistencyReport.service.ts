import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { LifePersistencyIntegrationRepository } from "../repositories/lifePersistencyIntegration.repository";
import { Constants } from "src/config/constants/constants";
import { LifePersistencyReportQueryDto } from "../dto/lifePersistencyIntegration.dto";
import { MessageConstants } from "src/config/constants/message.constants";
import { ServiceError } from "src/decorators/service-error.decorator";
import { TblInsLifeTickets } from "src/sql/entities/TblInsLifeTickets";
import { TblTickets } from "src/sql/entities/TblTickets";
import moment from "moment-timezone";

@Injectable()
export class LifePersistencyReportService {
    constructor(
        private lifePersistencyIntegrationRepository: LifePersistencyIntegrationRepository,
        @InjectRepository(TblInsLifeTickets)
        private tblInsLifeTickets: Repository<TblInsLifeTickets>,
    ) {}

    @ServiceError("LPIS001", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_REPORT_FAILED)
    public async getReport(query: LifePersistencyReportQueryDto) {
        const fromDate = moment(query.from_date, "DD/MM/YYYY").startOf("day").toDate();
        const toDate = moment(query.to_date, "DD/MM/YYYY").endOf("day").toDate();
        const insurerId = query.insurer_id;

        const summaryData = await this.getSummaryData(fromDate, toDate);

        const insurerData = await this.getInsurerData(fromDate, toDate, insurerId);

        return {
            summary: summaryData.summary,
            insurers: summaryData.insurers,
            insurerData: insurerData,
        };
    }

    @ServiceError("LPIS002", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_SUMMARY_FAILED)
    public async getSummaryData(fromDate: Date, toDate: Date) {
        const dateMatch = { createdAt: { $gte: fromDate, $lte: toDate } };
        const [aggregatedSummaryData, aggregatedInsurers] = await Promise.all([
            this.lifePersistencyIntegrationRepository.aggregate([
                {
                    $match: dateMatch,
                },
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        error: {
                            $sum: {
                                $cond: [
                                    { $eq: ["$status", Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.FAILED] },
                                    1,
                                    0,
                                ],
                            },
                        },
                        processed: {
                            $sum: {
                                $cond: [
                                    {
                                        $in: [
                                            "$status",
                                            [
                                                Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.SUCCESS,
                                                Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.FAILED,
                                            ],
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },
                        notProcessed: {
                            $sum: {
                                $cond: [{ $eq: ["$status", Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.NEW] }, 1, 0],
                            },
                        },
                    },
                },
            ]),
            this.lifePersistencyIntegrationRepository.aggregate([
                {
                    $match: {
                        ...dateMatch,
                        insurer_id: { $exists: true, $ne: null },
                    },
                },
                {
                    $group: {
                        _id: "$insurer_id",
                        insurer_name: { $first: "$insurer_name" },
                    },
                },
                {
                    $project: {
                        _id: 0,
                        insurer_id: "$_id",
                        insurer_name: 1,
                    },
                },
                {
                    $sort: { insurer_id: 1 },
                },
            ]),
        ]);

        const data = aggregatedSummaryData[0] || { total: 0, error: 0, processed: 0, notProcessed: 0 };

        const insurers = aggregatedInsurers.map((i: { insurer_id: number; insurer_name?: string }) => ({
            insurer_id: i.insurer_id,
            insurer_name: i.insurer_name,
        }));

        const totalCount = data.total || 0;
        const totalErrorCount = data.error || 0;
        const totalProcessedCount = data.processed || 0;
        const totalNotProcessedCount = data.notProcessed || 0;

        const errorPercent = totalProcessedCount > 0 ? (totalErrorCount / totalProcessedCount) * 100 : 0;
        const notProcessedPercent = totalCount > 0 ? (totalNotProcessedCount / totalCount) * 100 : 0;

        const summary = {
            insurersTracked: insurers.length,
            errorThreshold: Constants.LIFE_PERSISTENCY_SUMMARY_ERROR_THRESHOLD,
            notProcessedThreshold: Constants.LIFE_PERSISTENCY_SUMMARY_NOT_PROCESSED_THRESHOLD,
            insurersWithErrorPercentAboveThreshold:
                errorPercent > Constants.LIFE_PERSISTENCY_SUMMARY_ERROR_THRESHOLD ? 1 : 0,
            insurersWithNotProcessedPercentAboveThreshold:
                notProcessedPercent > Constants.LIFE_PERSISTENCY_SUMMARY_NOT_PROCESSED_THRESHOLD ? 1 : 0,
        };
        return { insurers, summary };
    }

    @ServiceError("LPIS003", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_INSURER_DATA_FAILED)
    public async getInsurerData(fromDate: Date, toDate: Date, insurerId: number) {
        const processedMatch = {
            insurer_id: insurerId,
            createdAt: { $gte: fromDate, $lte: toDate },
        };

        const processedStatuses = [
            Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.SUCCESS,
            Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.FAILED,
        ];

        const queryData = await this.getQueryData(processedMatch, processedStatuses, insurerId);

        const data = queryData.mongoData[0] || {
            totalApiHits: 0,
            failedApiHits: 0,
            processedPolicies: 0,
        };
        const totalBase = queryData.totalBase;

        const processedCount = data.processedPolicies || 0;
        const totalApiHits = data.totalApiHits || 0;
        const failedApiHits = data.failedApiHits || 0;

        const notProcessedCount = totalBase - processedCount;

        const processedPercent = totalBase > 0 ? Math.round((processedCount / totalBase) * 1000) / 10 : 0;

        const notProcessedPercent = totalBase > 0 ? Math.round((notProcessedCount / totalBase) * 1000) / 10 : 0;

        const failedApiHitsPercent = totalApiHits > 0 ? Math.round((failedApiHits / totalApiHits) * 1000) / 10 : 0;

        const daysInRange = moment(toDate).diff(moment(fromDate), "days") + 1;

        const expectedCycle =
            processedCount > 0
                ? Math.floor((Constants.LIFE_PERSISTENCY_POLICIES_PER_DAY * daysInRange) / processedCount)
                : 0;

        const actualCycle = processedCount > 0 ? Math.floor(totalApiHits / processedCount) : 0;

        const deviation = actualCycle - expectedCycle;

        const deviationPercent = expectedCycle > 0 ? Math.round((deviation / expectedCycle) * 1000) / 10 : 0;

        return {
            totalBase,
            processedCount,
            notProcessedCount,
            processedPercent,
            notProcessedPercent,
            totalApiHits,
            failedApiHits,
            failedApiHitsPercent,
            expectedCycle,
            actualCycle,
            deviation,
            deviationPercent,
        };
    }

    @ServiceError("LPIS004", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_QUERY_DATA_FAILED)
    public async getQueryData(processedMatch: any, processedStatuses: any[], insurerId: number) {
        const [totalBase, mongoData] = await Promise.all([
            this.tblInsLifeTickets
                .createQueryBuilder("life")
                .innerJoin(TblTickets, "ticket", "ticket.id = life.ticketId")
                .where("life.insurerId = :insurerId", { insurerId })
                .andWhere("ticket.status = :status", {
                    status: Constants.LIFE_PERSISTENCY_BOOKED_TICKET_STATUS,
                })
                .andWhere("life.policyNumber IS NOT NULL")
                .andWhere("life.policyNumber NOT REGEXP :pattern", {
                    pattern: "-A+$",
                })
                .getCount(),

            this.lifePersistencyIntegrationRepository.aggregate([
                {
                    $match: processedMatch,
                },
                {
                    $group: {
                        _id: null,
                        totalApiHits: {
                            $sum: {
                                $cond: [{ $in: ["$status", processedStatuses] }, 1, 0],
                            },
                        },
                        failedApiHits: {
                            $sum: {
                                $cond: [
                                    { $eq: ["$status", Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.FAILED] },
                                    1,
                                    0,
                                ],
                            },
                        },
                        processedPolicies: {
                            $addToSet: {
                                $cond: [{ $in: ["$status", processedStatuses] }, "$policy_number", null],
                            },
                        },
                    },
                },
                {
                    $project: {
                        _id: 0,
                        totalApiHits: 1,
                        failedApiHits: 1,
                        processedPolicies: {
                            $size: {
                                $filter: {
                                    input: "$processedPolicies",
                                    as: "policy",
                                    cond: { $ne: ["$$policy", null] },
                                },
                            },
                        },
                    },
                },
            ]),
        ]);

        return {
            totalBase,
            mongoData,
        };
    }
}
