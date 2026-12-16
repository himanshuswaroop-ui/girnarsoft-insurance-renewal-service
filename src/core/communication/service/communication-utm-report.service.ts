import { Inject, Injectable } from "@nestjs/common";
import { CommunicationsEmailRepository } from "../repositories/communication.email.repository";
import { CommunicationsSMSRepository } from "../repositories/communication.sms.repository";
import { CommunicationsWhatsappRepository } from "../repositories/communication.whatsapp.repository";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import moment from "moment-timezone";
import { CommunicationReportDto, GetCommunicationLogDto } from "../dto/communication-report.dto";
import { RedisCacheService } from "src/lib/redis.lib";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import { ICommUtmFailureDump } from "../interfaces/communication-report.interface";

@Injectable()
export class CommunicationUTMReportsService {
    // This service is used for fetching communication utm reports for sms, email and whatsapp
    constructor(
        private communicationsSMSRepository: CommunicationsSMSRepository,
        private communicationsWhatsappRepository: CommunicationsWhatsappRepository,
        private communicationsEmailRepository: CommunicationsEmailRepository,
        public redisService: RedisCacheService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly campaignMapping = {
        b2c_motor_renewal_reminders: { businessType: "B2C", productType: "motor" },
        b2c_health_renewal_reminders: { businessType: "B2C", productType: "health" },
        b2c_health_voicebot_payment: { businessType: "B2C", productType: "health" },
    };

    async getCommunicationUtmData(reqData: CommunicationReportDto) {
        try {
            const cacheKey = this.redisService.generateRedisKey(reqData);
            this.logger.info(" CommunicationReportsService ~ getCommunicationUtmData ~ cacheKey:", { cacheKey });

            const cacheData = await this.redisService.get(cacheKey);
            if (!ValidationUtility.isEmpty(cacheData)) {
                return cacheData;
            }

            const queryRepository = this.getQueryRepository(reqData.communication_medium);
            let aggregatePipelineStages;
            if (
                reqData.communication_campaign ===
                    Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment &&
                reqData.searchBy === Constants.SEARCH_BY.ITMS_TICKET_ID
            ) {
                aggregatePipelineStages = this.getPipelineStageVoicebotItmsQuery(reqData);
            } else if (
                reqData.communication_campaign ===
                    Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment &&
                reqData.searchBy === Constants.SEARCH_BY.DEFAULT
            ) {
                aggregatePipelineStages =
                    reqData.view_type === Constants.VIEW_TYPE.UNIQUE
                        ? this.getPipelineStageVoicebotUniqueQuery(reqData)
                        : this.getPipelineStageVoicebotOverallQuery(reqData);
            } else {
                aggregatePipelineStages = this.getPipelineStageQuery(reqData);
            }
            const reportData = await queryRepository.aggregateQuery(aggregatePipelineStages);
            await this.redisService.set(cacheKey, reportData, 1 * 60);
            return Promise.resolve(reportData);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CURS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private getQueryRepository(communication_medium: number) {
        switch (communication_medium) {
            case Constants.COMMUNICATION_MEDIUM.SMS:
                return this.communicationsSMSRepository;
            case Constants.COMMUNICATION_MEDIUM.WHATSAPP:
                return this.communicationsWhatsappRepository;
            case Constants.COMMUNICATION_MEDIUM.EMAIL:
                return this.communicationsEmailRepository;
            default:
                throw ResponseFormatter.getFormattedError(
                    "CURS002",
                    MessageConstants.COMMUNICATION_REPORT_ERROR.INVALID_COMM_TYPE,
                );
        }
    }

    private getPipelineStageQuery(reqData: CommunicationReportDto) {
        const { communication_medium, communication_campaign, searchBy, itms_id, start_date, end_date } = reqData;
        const { businessType, productType } = this.getCampaignDetails(communication_campaign);

        const matchStage =
            searchBy === "itms_tckt_id"
                ? this.getMatchStageForItmsId(itms_id, businessType, productType, communication_campaign)
                : this.getMatchStageForDateRange(
                      start_date,
                      end_date,
                      businessType,
                      productType,
                      communication_campaign,
                  );

        const projectStage = {
            $project: {
                itms_ticket_id: 1,
                status: 1,
                remaining_days: 1,
                trackingId: 1,
                // product_type: 1,
                // business_source: 1,
            },
        };
        const lookupStage = {
            $lookup: {
                from: "utm_tracker",
                let: { trackingId: { $toObjectId: "$trackingId" } }, // Convert string to ObjectId
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ["$_id", "$$trackingId"] },
                        },
                    },
                    { $sort: { total_clicks: -1 } },
                    { $limit: 1 },
                ],
                as: "utm_data",
            },
        };
        const unwindStage = {
            $unwind: {
                path: "$utm_data",
                preserveNullAndEmptyArrays: true,
            },
        };
        const matchStage2 = {
            $match: {
                $or: [{ "utm_data.utm_campaign": reqData.communication_campaign }, { utm_data: { $eq: null } }],
            },
        };
        const groupStage = {
            $group: {
                _id: "$remaining_days",
                success: { $sum: { $cond: [{ $eq: ["$status", 1] }, 1, 0] } },
                failed: { $sum: { $cond: [{ $eq: ["$status", 0] }, 1, 0] } },
                unique_click: { $sum: { $cond: [{ $gt: ["$utm_data.total_clicks", 0] }, 1, 0] } },
            },
        };
        const projectStage2 = {
            $project: {
                _id: 0,
                frequency_type: "$_id",
                success: 1,
                failed: 1,
                unique_click: 1,
            },
        };
        const sortStage = {
            $sort: { frequency_type: -1 },
        };

        return [matchStage, projectStage, lookupStage, unwindStage, matchStage2, groupStage, projectStage2, sortStage];
    }

    private getMatchStageForItmsId(
        itms_id: number,
        businessType: string,
        productType: string,
        communication_campaign: string,
    ) {
        if (!itms_id) {
            throw ResponseFormatter.getFormattedError(
                "CURS004",
                MessageConstants.COMMUNICATION_REPORT_ERROR.MISSING_ITMS_ID,
            );
        }
        const match: any = {
            itms_ticket_id: itms_id,
            business_source: businessType,
            product_type: productType,
        };

        if (communication_campaign !== Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment) {
            match.remaining_days = { $in: Constants.REMAINING_DAYS };
        }

        return { $match: match };
    }

    private getMatchStageForDateRange(
        start_date: string,
        end_date: string,
        businessType: string,
        productType: string,
        communication_campaign: string,
    ) {
        const match: any = {
            createdAt: {
                $gte: moment(start_date).startOf("day").toDate(),
                $lte: moment(end_date).endOf("day").toDate(),
            },
            business_source: businessType,
            product_type: productType,
        };

        if (communication_campaign !== Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment) {
            match.remaining_days = { $in: Constants.REMAINING_DAYS };
        }

        return { $match: match };
    }

    private getCampaignDetails(communication_campaign: string) {
        const campaignDetails = this.campaignMapping[communication_campaign];
        if (!campaignDetails) {
            throw ResponseFormatter.getFormattedError(
                "CURS003",
                MessageConstants.COMMUNICATION_REPORT_ERROR.INVALID_CAMPAIGN_TYPE,
            );
        }

        return campaignDetails;
    }

    public async downloadUtmFailureDump(reqData: CommunicationReportDto) {
        try {
            const { communication_medium, communication_campaign, searchBy, itms_id, start_date, end_date } = reqData;
            const { businessType, productType } = this.getCampaignDetails(communication_campaign);
            const commMediumText =
                communication_medium === Constants.COMMUNICATION_MEDIUM.SMS
                    ? "sms"
                    : communication_medium === Constants.COMMUNICATION_MEDIUM.WHATSAPP
                    ? "whatsapp"
                    : "email";

            let conditionObj;
            const allowedRemainingDays = Constants.REMAINING_DAYS;
            if (searchBy === "itms_tckt_id") {
                conditionObj = {
                    itms_ticket_id: itms_id,
                    status: Constants.COMMUNICATION_STATUS.FAILED,
                    product_type: productType,
                };
                if (communication_campaign === Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment) {
                    conditionObj.remaining_days = { $nin: allowedRemainingDays };
                } else {
                    conditionObj.remaining_days = { $in: allowedRemainingDays };
                }
            } else {
                conditionObj = {
                    product_type: productType,
                    createdAt: {
                        $gte: moment(start_date, "YYYY-MM-DD").startOf("day").toDate(),
                        $lte: moment(end_date, "YYYY-MM-DD").endOf("day").toDate(),
                    },
                    business_source: businessType,
                    status: Constants.COMMUNICATION_STATUS.FAILED,
                };
                if (communication_campaign === Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment) {
                    conditionObj.remaining_days = { $nin: allowedRemainingDays };
                } else {
                    conditionObj.remaining_days = { $in: allowedRemainingDays };
                }
            }
            let projectionObj: any = { remaining_days: 1, itms_ticket_id: 1, response: 1 };
            if (
                communication_campaign === Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment &&
                searchBy === "itms_tckt_id"
            ) {
                projectionObj = { remaining_days: 1, itms_ticket_id: 1, response: 1, createdAt: 1 };
            }
            const queryRepository = this.getQueryRepository(communication_medium);
            const failureJsonData = await queryRepository.find(conditionObj, projectionObj);
            const formatData = this.formatDataForFailure(
                failureJsonData,
                communication_campaign,
                commMediumText,
                searchBy,
            );
            const fileBuffer = await FileWriterUtilityService.generateXlsxFileAndReturnBuffer(formatData);
            return fileBuffer;
        } catch (err) {
            this.logger.error(" CommunicationUTMReportsService ~ downloadUtmFailureDump ~ err:");
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CURS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private formatDataForFailure(
        failureJsonData: any[],
        communication_campaign: string,
        commMediumText: string,
        searchBy: string,
    ) {
        return failureJsonData.map((data) => {
            const formattedData: ICommUtmFailureDump = {
                itms_id: data.itms_ticket_id,
                communication_campaign,
                communication_medium: commMediumText,
                failure_reason: data.response,
            };

            if (
                communication_campaign === Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment &&
                searchBy === Constants.SEARCH_BY.ITMS_TICKET_ID
            ) {
                formattedData.sent_date = moment(data.createdAt).tz("Asia/Kolkata").format("DD-MM-YYYY hh:mm A");
            } else if (
                !(
                    communication_campaign === Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment &&
                    searchBy === Constants.SEARCH_BY.DEFAULT
                )
            ) {
                formattedData.frequency = data.remaining_days;
            }

            return formattedData;
        });
    }

    public async getCommunicationLogData(queryData: GetCommunicationLogDto) {
        try {
            const { communication_medium, itms_id, frequency_type, communication_campaign, sent_date } = queryData;
            const queryRepository = this.getQueryRepository(communication_medium);
            const { businessType, productType } = this.getCampaignDetails(communication_campaign);
            let conditionObj: any = {
                itms_ticket_id: itms_id,
                remaining_days: frequency_type,
                business_source: businessType,
                product_type: productType,
            };
            if (
                communication_campaign === Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_voicebot_payment &&
                sent_date
            ) {
                conditionObj = {
                    itms_ticket_id: itms_id,
                    business_source: businessType,
                    product_type: productType,
                    createdAt: sent_date,
                };
            }
            const logData = await queryRepository.find(conditionObj, {});
            this.logger.debug(" CommunicationUTMReportsService ~ getCommunicationLogData ~ logData:", logData);
            return Promise.resolve(logData);
        } catch (err) {
            this.logger.error(" CommunicationUTMReportsService ~ getCommunicationLogData ~ err:", { err });
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CURS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    private getPipelineStageVoicebotOverallQuery(reqData: CommunicationReportDto) {
        const { communication_medium, communication_campaign, start_date, end_date } = reqData;
        const { businessType, productType } = this.getCampaignDetails(communication_campaign);

        const matchStage = this.getMatchStageForDateRange(
            start_date,
            end_date,
            businessType,
            productType,
            communication_campaign,
        );

        const projectStage = {
            $project: {
                itms_ticket_id: 1,
                status: 1,
                remaining_days: 1,
                trackingId: 1,
                // product_type: 1,
                // business_source: 1,
            },
        };
        const setSafeTrackingIdStage = {
            $set: {
                safeTrackingId: {
                    $cond: [
                        {
                            $and: [
                                { $eq: [{ $type: "$trackingId" }, "string"] },
                                { $regexMatch: { input: "$trackingId", regex: /^[a-fA-F0-9]{24}$/ } },
                            ],
                        },
                        { $toObjectId: "$trackingId" },
                        "$trackingId",
                    ],
                },
            },
        };
        const lookupStage = {
            $lookup: {
                from: "utm_tracker",
                let: { trackingId: "$safeTrackingId" },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ["$_id", "$$trackingId"] },
                        },
                    },
                    { $sort: { total_clicks: -1 } },
                    { $limit: 1 },
                ],
                as: "utm_data",
            },
        };

        const unwindStage = {
            $unwind: {
                path: "$utm_data",
                preserveNullAndEmptyArrays: true,
            },
        };
        const matchStage2 = {
            $match: {
                $or: [{ "utm_data.utm_campaign": reqData.communication_campaign }, { utm_data: { $eq: null } }],
            },
        };
        const groupStage = {
            $group: {
                _id: null,
                total_sent: { $sum: 1 },
                success: { $sum: { $cond: [{ $eq: ["$status", 1] }, 1, 0] } },
                failed: { $sum: { $cond: [{ $eq: ["$status", 0] }, 1, 0] } },
                unique_click: {
                    $sum: {
                        $cond: [
                            {
                                $gt: ["$utm_data.total_clicks", 0],
                            },
                            1,
                            0,
                        ],
                    },
                },
                total_clicks: {
                    $sum: {
                        $cond: [
                            {
                                $gt: ["$utm_data.total_clicks", 0],
                            },
                            "$utm_data.total_clicks",
                            0,
                        ],
                    },
                },
            },
        };
        const projectStage2 = {
            $project: {
                _id: 0,
                success: 1,
                failed: 1,
                unique_click: 1,
                total_clicks: 1,
            },
        };
        const sortStage = {
            $sort: { frequency_type: -1 },
        };

        return [
            matchStage,
            projectStage,
            setSafeTrackingIdStage,
            lookupStage,
            unwindStage,
            matchStage2,
            groupStage,
            projectStage2,
            sortStage,
        ];
    }
    private getPipelineStageVoicebotUniqueQuery(reqData: CommunicationReportDto) {
        const { communication_medium, communication_campaign, start_date, end_date } = reqData;
        const { businessType, productType } = this.getCampaignDetails(communication_campaign);

        const matchStage = this.getMatchStageForDateRange(
            start_date,
            end_date,
            businessType,
            productType,
            communication_campaign,
        );

        const projectStage = {
            $project: {
                itms_ticket_id: 1,
                status: 1,
                remaining_days: 1,
                trackingId: 1,
                // product_type: 1,
                // business_source: 1,
            },
        };
        const setSafeTrackingIdStage = {
            $set: {
                safeTrackingId: {
                    $cond: [
                        {
                            $and: [
                                { $eq: [{ $type: "$trackingId" }, "string"] },
                                { $regexMatch: { input: "$trackingId", regex: /^[a-fA-F0-9]{24}$/ } },
                            ],
                        },
                        { $toObjectId: "$trackingId" },
                        "$trackingId",
                    ],
                },
            },
        };
        const lookupStage = {
            $lookup: {
                from: "utm_tracker",
                let: { trackingId: "$safeTrackingId" },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ["$_id", "$$trackingId"] },
                        },
                    },
                    { $sort: { total_clicks: -1 } },
                    { $limit: 1 },
                ],
                as: "utm_data",
            },
        };
        const unwindStage = {
            $unwind: {
                path: "$utm_data",
                preserveNullAndEmptyArrays: true,
            },
        };
        const matchStage2 = {
            $match: {
                $or: [{ "utm_data.utm_campaign": reqData.communication_campaign }, { utm_data: { $eq: null } }],
            },
        };
        const groupByTicketStage = {
            $group: {
                _id: "$itms_ticket_id",
                total: { $sum: 1 },
                hasSuccess: { $max: { $cond: [{ $eq: ["$status", 1] }, 1, 0] } },
                hasFailure: { $min: { $cond: [{ $eq: ["$status", 0] }, 1, 0] } }, // to detect all are 0s
                hasClick: { $max: { $cond: [{ $gt: ["$utm_data.total_clicks", 0] }, 1, 0] } },
            },
        };
        const finalGroupStage = {
            $group: {
                _id: null,
                total: { $sum: 1 },
                success: { $sum: "$hasSuccess" },
                failed: {
                    $sum: {
                        $cond: [
                            {
                                $and: [{ $eq: ["$hasSuccess", 0] }, { $eq: ["$hasFailure", 1] }],
                            },
                            1,
                            0,
                        ],
                    },
                },
                clicks: { $sum: "$hasClick" },
            },
        };

        const projectStage2 = {
            $project: {
                _id: 0,
                total: 1,
                success: 1,
                failed: 1,
                clicks: 1,
            },
        };
        const sortStage = {
            $sort: { frequency_type: -1 },
        };

        return [
            matchStage,
            projectStage,
            setSafeTrackingIdStage,
            lookupStage,
            unwindStage,
            matchStage2,
            groupByTicketStage,
            finalGroupStage,
            projectStage2,
            sortStage,
        ];
    }
    private getPipelineStageVoicebotItmsQuery(reqData: CommunicationReportDto) {
        const { communication_medium, communication_campaign, itms_id } = reqData;
        const { businessType, productType } = this.getCampaignDetails(communication_campaign);

        const matchStage = this.getMatchStageForItmsId(itms_id, businessType, productType, communication_campaign);

        const projectStage = {
            $project: {
                itms_ticket_id: 1,
                status: 1,
                remaining_days: 1,
                trackingId: 1,
                createdAt: 1,
            },
        };
        const setSafeTrackingIdStage = {
            $set: {
                safeTrackingId: {
                    $cond: [
                        {
                            $and: [
                                { $eq: [{ $type: "$trackingId" }, "string"] },
                                { $regexMatch: { input: "$trackingId", regex: /^[a-fA-F0-9]{24}$/ } },
                            ],
                        },
                        { $toObjectId: "$trackingId" },
                        "$trackingId",
                    ],
                },
            },
        };
        const lookupStage = {
            $lookup: {
                from: "utm_tracker",
                let: { trackingId: "$safeTrackingId" },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ["$_id", "$$trackingId"] },
                        },
                    },
                    { $sort: { total_clicks: -1 } },
                    { $limit: 1 },
                ],
                as: "utm_data",
            },
        };
        const unwindStage = {
            $unwind: {
                path: "$utm_data",
                preserveNullAndEmptyArrays: true,
            },
        };
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        const matchStage2 = {
            $match: {
                $or: [{ "utm_data.utm_campaign": reqData.communication_campaign }, { utm_data: { $eq: null } }],
                createdAt: { $gte: thirtyDaysAgo },
            },
        };
        const finalProjectionStage = {
            $project: {
                _id: 0,
                sent_date: "$createdAt",
                success: {
                    $cond: [{ $eq: ["$status", 1] }, 1, 0],
                },
                failed: {
                    $cond: [{ $eq: ["$status", 0] }, 1, 0],
                },
                unique_click: {
                    $cond: [{ $gt: ["$utm_data.total_clicks", 0] }, 1, 0],
                },
                total_clicks: {
                    $ifNull: ["$utm_data.total_clicks", 0],
                },
            },
        };
        const sortStage = {
            $sort: { sent_date: -1 },
        };

        return [
            matchStage,
            projectStage,
            setSafeTrackingIdStage,
            lookupStage,
            unwindStage,
            matchStage2,
            finalProjectionStage,
            sortStage,
        ];
    }
}
