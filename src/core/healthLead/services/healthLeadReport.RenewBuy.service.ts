import moment = require("moment-timezone");
import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { HealthLeadReportDto } from "../dto/healthLeadReport.dto";
import { RenewBuyHealthLeadAuditRepository } from "../repositories/renewBuyHealthLeadAudit.repository";

@Injectable()
export class HealthLeadReportRenewBuyService {
    constructor(
        private readonly renewBuyHealthLeadAuditRepository: RenewBuyHealthLeadAuditRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getRenewBuyLeadAuditReport(query: HealthLeadReportDto) {
        try {
            const limit = query.limit ?? 20;
            const page_no = query.page_no || 1;
            const skipValue = (page_no - 1) * limit;
            const findCondition: any = {};

            if (query.ticket_id) {
                findCondition.itms_ticket_id = Number(query.ticket_id);
            }
            if (query.status) {
                findCondition.final_status = query.status;
            }
            if (query.startDate && query.endDate) {
                findCondition.createdAt = {
                    $gte: moment(query.startDate).startOf("day").toDate(),
                    $lte: moment(query.endDate).endOf("day").toDate(),
                };
            }

            const [countData, auditData, summaryData]: any[] = await Promise.all([
                this.renewBuyHealthLeadAuditRepository.countDocuments(findCondition),
                this.renewBuyHealthLeadAuditRepository.find(findCondition, {}, { _id: -1 }, skipValue, limit),
                this.renewBuyHealthLeadAuditRepository.aggregateQuery([
                    { $match: findCondition },
                    {
                        $facet: {
                            counts: [
                                {
                                    $group: {
                                        _id: null,
                                        totalLeads: { $sum: 1 },
                                        successLeads: {
                                            $sum: {
                                                $cond: [
                                                    { $eq: ["$final_status", Constants.LEAD_PUSH_STATUS.SUCCESS] },
                                                    1,
                                                    0,
                                                ],
                                            },
                                        },
                                        failedLeads: {
                                            $sum: {
                                                $cond: [
                                                    { $eq: ["$final_status", Constants.LEAD_PUSH_STATUS.FAILED] },
                                                    1,
                                                    0,
                                                ],
                                            },
                                        },
                                        leadsWithMissingFields: {
                                            $sum: {
                                                $cond: [{ $gt: ["$missing_field_count", 0] }, 1, 0],
                                            },
                                        },
                                        successLeadsWithMissingFields: {
                                            $sum: {
                                                $cond: [
                                                    {
                                                        $and: [
                                                            {
                                                                $eq: [
                                                                    "$final_status",
                                                                    Constants.LEAD_PUSH_STATUS.SUCCESS,
                                                                ],
                                                            },
                                                            { $gt: ["$missing_field_count", 0] },
                                                        ],
                                                    },
                                                    1,
                                                    0,
                                                ],
                                            },
                                        },
                                        failedLeadsWithMissingFields: {
                                            $sum: {
                                                $cond: [
                                                    {
                                                        $and: [
                                                            {
                                                                $eq: [
                                                                    "$final_status",
                                                                    Constants.LEAD_PUSH_STATUS.FAILED,
                                                                ],
                                                            },
                                                            { $gt: ["$missing_field_count", 0] },
                                                        ],
                                                    },
                                                    1,
                                                    0,
                                                ],
                                            },
                                        },
                                    },
                                },
                                {
                                    $project: {
                                        _id: 0,
                                        totalLeads: 1,
                                        successLeads: 1,
                                        failedLeads: 1,
                                        leadsWithMissingFields: 1,
                                        successLeadsWithMissingFields: 1,
                                        failedLeadsWithMissingFields: 1,
                                    },
                                },
                            ],
                            missingFieldSummary: [
                                { $unwind: "$missing_fields" },
                                {
                                    $group: {
                                        _id: {
                                            fieldPath: "$missing_fields.fieldPath",
                                            sourceType: "$missing_fields.sourceType",
                                            sources: "$missing_fields.sources",
                                        },
                                        count: { $sum: 1 },
                                    },
                                },
                                {
                                    $project: {
                                        _id: 0,
                                        fieldPath: "$_id.fieldPath",
                                        sourceType: "$_id.sourceType",
                                        sources: "$_id.sources",
                                        count: 1,
                                    },
                                },
                                { $sort: { count: -1, fieldPath: 1 } },
                            ],
                        },
                    },
                ]),
            ]);

            const summary = summaryData?.[0]?.counts?.[0] || {
                totalLeads: 0,
                successLeads: 0,
                failedLeads: 0,
                leadsWithMissingFields: 0,
                successLeadsWithMissingFields: 0,
                failedLeadsWithMissingFields: 0,
            };

            return Promise.resolve({
                message: "Success",
                data: {
                    summary,
                    missingFieldSummary: summaryData?.[0]?.missingFieldSummary || [],
                    leads: auditData,
                    countData,
                },
            });
        } catch (err) {
            this.logger.error(" ~ HealthLeadReportRenewBuyService ~ getRenewBuyLeadAuditReport ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLRS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
