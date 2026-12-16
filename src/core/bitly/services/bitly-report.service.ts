import { Inject, Injectable } from "@nestjs/common";
import { BitlyDataDto, BitlySheetListDto } from "../dto/bitly.dto";
import { BitlyRepository } from "../repositories/bitly.repository";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import moment = require("moment-timezone");
import { BitlySheetRepository } from "../repositories/bitly-sheets.repository";

@Injectable()
export class BitlyReportService {
    constructor(
        private readonly bitlyRepository: BitlyRepository,
        private readonly bitlySheetRepository: BitlySheetRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getBitlyDashData(query: BitlyDataDto) {
        try {
            const options: any = {};
            const sortOptions = { _id: -1 };
            const limit = 20;
            const page_no = query.page_no || 1;
            const skipValue = (page_no - 1) * limit;
            if (!query.is_data_for_export) {
                options.limit = limit;
                options.skipValue = skipValue;
            }

            options.sortOptions = sortOptions;

            const projections = {
                _id: 1,
                itms_ticket_id: 1,
                policy_number: 1,
                bitly_url: 1,
                lob: 1,
                status: 1,
                retry: 1,
                failed_reason: 1,
                source: 1,
                sub_source: 1,
                partner_name: 1,
                dealer_gcd_id: 1,
                createdAt: 1,
                updatedAt: 1,
            };

            const findCondition: any = {};
            if (query.ticket_id) findCondition.itms_ticket_id = query.ticket_id;
            if (query.policy_number) findCondition.policy_number = query.policy_number;
            if (query.lob) findCondition.lob = query.lob;
            if (query.status)
                findCondition.status = Constants.BITLY_CONFIG.BITLY_STATUS_CODE[query.status.toUpperCase()];
            if (query.startDate && query.endDate) {
                findCondition.createdAt = {
                    $gte: moment(query.startDate).startOf("day"),
                    $lt: moment(query.endDate).endOf("day"),
                };
            } else if (query.startDate) {
                findCondition.createdAt = { $gt: moment(query.startDate).startOf("day") };
            } else if (query.endDate) {
                findCondition.createdAt = { $lt: moment(query.endDate).endOf("day") };
            }

            const successResponse = await this.bitlyRepository.find(findCondition, projections, options);

            this.logger.debug("BitlyReportService ~ getBitlyDashData ~ query:", findCondition);

            const [TotalReceived, SucessCount, FailedCount, InProcessCount, UnpickedCount] = await Promise.all([
                this.getBitlyDashBoardCount(query),
                this.getBitlyDashBoardCount(query, Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS),
                this.getBitlyDashBoardCount(query, Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED),
                this.getBitlyDashBoardCount(query, Constants.BITLY_CONFIG.BITLY_STATUS_CODE.IN_PROCESS),
                this.getBitlyDashBoardCount(query, Constants.BITLY_CONFIG.BITLY_STATUS_CODE.UNPICKED),
            ]);

            const countData = {
                totalReceived: TotalReceived ? TotalReceived : 0,
                sucessCount: SucessCount ? SucessCount : 0,
                failedCount: FailedCount ? FailedCount : 0,
                inProcessCount: InProcessCount ? InProcessCount : 0,
                unpickedCount: UnpickedCount ? UnpickedCount : 0,
            };

            const updatedSuccessResponse = successResponse.map((successLead) => {
                const newLead = { ...successLead }._doc;
                newLead.status = Object.entries(Constants.BITLY_CONFIG.BITLY_STATUS_CODE).find(
                    ([key, val]) => val === newLead.status,
                )[0];
                if (newLead.failed_reason) {
                    newLead.failed_reason = Object.entries(Constants.BITLY_CONFIG.BITLY_FAILED_REASON).find(
                        ([key, val]) => val === newLead.failed_reason,
                    )[0];
                } else {
                    newLead.failed_reason = "N.A.";
                }
                return newLead;
            });

            const resData = {
                data: updatedSuccessResponse,
                count: countData,
            };
            this.logger.debug("BitlyService ~ getBitlyDashData ~ resData:", updatedSuccessResponse);
            this.logger.debug("BitlyService ~ getBitlyDashData ~ countData:", countData);
            return resData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getBitlyDashBoardCount(query: BitlyDataDto, statusCode?: number) {
        try {
            const findCondition: any = {};
            if (query.startDate && query.endDate) {
                findCondition.createdAt = {
                    $gte: moment(query.startDate).startOf("day"),
                    $lt: moment(query.endDate).endOf("day"),
                };
            } else if (!query.startDate && !query.endDate) {
                const last7days = moment().subtract(7, "days").startOf("day");
                findCondition.createdAt = {
                    $gte: last7days,
                };
            }
            if (query.lob) {
                findCondition.lob = query.lob;
            }
            if (statusCode !== undefined) {
                findCondition.status = statusCode;
            }

            this.logger.debug("BitlyReportService ~ getBitlyDashBoardCount ~ findCondition:", findCondition);
            const countResponse = await this.bitlyRepository.countDocuments(findCondition);
            return countResponse;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getBitlySheetData(query: BitlySheetListDto) {
        try {
            const findCondition: any = {};
            if (query.startDate || query.endDate) {
                findCondition.createdAt = {};
                if (query.startDate) {
                    findCondition.createdAt.$gte = moment(query.startDate).startOf("day");
                }
                if (query.endDate) {
                    findCondition.createdAt.$lt = moment(query.endDate).endOf("day");
                }
            } else {
                const last7days = moment().subtract(7, "days").startOf("day");
                findCondition.createdAt = {
                    $gte: last7days,
                };
            }

            const bitlySheetData = await this.bitlySheetRepository.findDocuments(findCondition);
            return Promise.resolve(bitlySheetData);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
