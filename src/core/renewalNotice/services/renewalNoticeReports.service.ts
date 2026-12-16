import { Injectable, Inject } from "@nestjs/common";
import { RenewalNoticeInsurerWiseReportsDto, RenewalNoticeReportsDto } from "../dto/renewalNoticeReport.dto";
import moment from "moment-timezone";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { RenewalNoticeRepository } from "../repositories/renewalNoticeModule.repository";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { Constants } from "src/config/constants/constants";
import { MotorLeadCountRepository } from "src/core/motorLead/repositories/motorLeadCount.repository";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { HealthLeadCountRepository } from "src/core/healthLead/repositories/healthLeadCount.repository";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import { Response } from "express";
import { createGzip } from "zlib";
import { pipeline as originalPipeline } from "stream";
import { promisify } from "util";
import { RenewalNoticeSheetUploaderRepository } from "../repositories/renewalNoticeSheetUploader.repository";
import { IMergedStatusItem } from "../interfaces/renewalNoticeModule.interface";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";

const pipeline = promisify(originalPipeline);

@Injectable()
export class RenewalNoticeReportsService {
    constructor(
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly renewalNoticeSheetUploaderRepository: RenewalNoticeSheetUploaderRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly healthLeadRepository: HealthLeadRepository,
    ) {}

    async getRNCount(query: RenewalNoticeReportsDto) {
        try {
            const { start_date, end_date, business_type } = query;

            const dbQuery: any = {
                createdAt: {
                    $gte: moment(start_date).startOf("day"),
                    $lte: moment(end_date).endOf("day"),
                },
                business_type,
                cron_code: { $ne: -1 },
            };

            const response = this.getAllStatusCount(dbQuery, business_type);
            return response;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    async getRNDataSheet(query: RenewalNoticeReportsDto): Promise<Buffer> {
        try {
            const { start_date, end_date, business_type, cron_code, status, retry } = query;

            const dbQuery: any = {
                createdAt: {
                    $gte: moment(start_date).startOf("day"),
                    $lte: moment(end_date).endOf("day"),
                },
                business_type,
            };

            const mongooseData = await this.fetchSpecificRNData(dbQuery, cron_code, status, retry);
            const filteredData = mongooseData.map((d) => d._doc);
            const fileBuffer = await FileWriterUtilityService.prepareCsvFromJson(filteredData);
            return fileBuffer;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getErrorResponseWithBody(
                    500,
                    "RNRS002",
                    MessageConstants.SOMETHING_WENT_WRONG,
                    JSON.stringify(err),
                    MessageConstants.SOMETHING_WENT_WRONG,
                ),
            );
        }
    }

    async getRenewalNoticeDownloadDataCompress(query: any, res: Response) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { start_date, end_date, business_type, cron_code, status, retry } = query;

            // query.isBusinessDb { this.getDownloadBD }
            const dbQuery: any = {
                createdAt: {
                    $gte: moment(start_date).startOf("day"),
                    $lte: moment(end_date).endOf("day"),
                },
                business_type,
            };

            dbQuery.cron_code = cron_code ? Number(cron_code) : { $ne: -1 };
            if (status !== undefined) {
                dbQuery.status = Number(status);
            }
            if (retry !== undefined) {
                dbQuery.retry = Number(retry);
            }
            const projection = {
                id: 1,
                insurer_id: 1,
                insurer_name: 1,
                broker_name: 1,
                business_type: 1,
                registration_number: 1,
                itms_flag: 1,
                file_name: 1,
                formatted_file_name: 1,
                cron_code: 1,
                status: 1,
                s3_url: 1,
                rn_month: 1,
                rn_year: 1,
                doc_id: 1,
                createdAt: 1,
                error_msg: 1,
                error_code: 1,
                chassis_number: 1,
                engine_number: 1,
                policy_number: 1,
                dealer_gcd_id: 1,
                dealer_name: 1,
                itms_status: 1,
                itms_ticket_id: 1,
                policy_end_date: 1,
                policy_id: 1,
                policy_start_date: 1,
                source: 1,
                sub_source: 1,
                vehicle_sub_type: 1,
                vehicle_type: 1,
                visit_id: 1,
            };
            const batchSize = 10000;
            const gzip = createGzip(); // Gzip compression stream
            const csvStream = this.generateCsvStream(dbQuery, projection, batchSize);
            await pipeline(csvStream, gzip, res).catch((err) => {
                console.error("Pipeline error:", err);
                throw new Error("Failed to process the CSV stream.");
            });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getErrorResponseWithBody(
                    500,
                    "RNRS002",
                    MessageConstants.SOMETHING_WENT_WRONG,
                    JSON.stringify(err),
                    MessageConstants.SOMETHING_WENT_WRONG,
                ),
            );
        }
    }

    private async *generateCsvStream(query: any, projection: any, batchSize: number) {
        let processedCount = 0;
        const totalCount = await this.renewalNoticeRepository.countDocs(query);
        console.log(" total count :", totalCount);
        // Add CSV header
        yield "Mongo Id,Insurer Id,Insurer Name,Broker Name,Business type,Registration No,Itms Flag,File Name,Formatted file name,Cron code,Status,Month,Year,Doc id,CreatedAt, Chassis Number, Engine Number, Policy Number, Dealer gcd_id, Dealer Name, Itms Status, Itms Ticket Id, Policy End Date, Policy Id, Policy Start Date, Source, Sub Source, Vehicle Sub Type, Vehicle Type, Visit Id, S3 URL,Error Message, Error Code\n";

        while (processedCount < totalCount) {
            const records = await this.renewalNoticeRepository.findWithOptions(
                query,
                projection,
                processedCount,
                batchSize,
            );
            if (!records || records.length === 0) {
                console.warn("No records found for query", query);
            } else {
                for (const record of records) {
                    yield `${record._id || ""},${record.insurer_id || ""},${record.insurer_name || ""},${
                        record.broker_name || ""
                    },${record.business_type || ""},${record.registration_number || ""},${record.itms_flag || ""},${
                        record.file_name || ""
                    },${record.formatted_file_name || ""},${record.cron_code || ""},${record.status || ""},${
                        record.rn_month || ""
                    },${record.rn_year || ""},${record.doc_id || ""},${record.createdAt || ""},${
                        record.chassis_number || ""
                    },${record.engine_number || ""},${record.policy_number || ""},${record.dealer_gcd_id || ""},${
                        record.dealer_name || ""
                    },${record.itms_status || ""},${record.itms_ticket_id || ""},${record.policy_end_date || ""},${
                        record.policy_id || ""
                    },${record.policy_start_date || ""},${record.source || ""},${record.sub_source || ""},${
                        record.vehicle_sub_type || ""
                    },${record.vehicle_type || ""},${record.visit_id || ""},${record.s3_url || ""},${
                        record.error_code || ""
                    },${record.error_msg || ""}\n`;
                }
                processedCount += records.length;
                console.log(" processed count :", processedCount);
            }
        }
    }

    async getInsurerWiseRNCount(query: RenewalNoticeInsurerWiseReportsDto): Promise<any> {
        try {
            const { rn_month, rn_year, business_type } = query;
            const vehicleType = query?.vehicle_type || undefined;
            const previousPolicyType = query?.previous_policy_type || undefined;

            const vehicleTypeArray = vehicleType ? (vehicleType !== "0" ? vehicleType.split(",") : []) : [];
            const previousPolicyTypeArray = previousPolicyType
                ? typeof previousPolicyType === "string" && previousPolicyType.toLowerCase() !== "all"
                    ? previousPolicyType.split(",")
                    : []
                : [];

            const groupOption = {
                _id: {
                    insurer_id: "$insurer_id",
                },
                insurer_name: { $first: "$insurer_name" },
                count: { $sum: 1 },
            };
            const matchObj: any = {
                rn_month,
                rn_year,
                business_type,
                cron_code: { $ne: -1 },
            };
            if (business_type === 1) {
                matchObj.vehicle_type = { $nin: [null, ""] };
            }
            const projectionObj = {
                _id: 0,
                insurer_id: "$_id.insurer_id",
                insurer_name: 1,
                count: 1,
            };
            //totalbase
            const totalEligibleLeadsOnITMS = await this.getTotalEligibleLeads(
                rn_month,
                rn_year,
                business_type,
                vehicleTypeArray,
                previousPolicyTypeArray,
            );

            const totalRnCount = await this.getTotalRnCount(matchObj, groupOption, projectionObj);

            const totalRnTaggedSuccesfully = await this.getTotalSuccessfulRnCount(
                rn_month,
                rn_year,
                business_type,
                vehicleTypeArray,
                previousPolicyTypeArray,
            );

            const responseObj = await this.prepareInsurerWiseCountObject(
                totalRnCount,
                totalRnTaggedSuccesfully,
                totalEligibleLeadsOnITMS,
            );
            return responseObj;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getAllStatusCount(dbQuery: any, business_type: string) {
        const [success, failed] = [1, 0];

        enum cronCode {
            FAILED_TO_PARSE_POLICY_NUMBER_AND_INSURER_NAME = Constants.RENEWAL_NOTICE_DASHBOARD_CRON_CODES
                .FAILED_TO_PARSE_POLICY_NUMBER_AND_INSURER_NAME,
            FAILED_TO_PASTE_DOC_URL_IN_LMW = Constants.RENEWAL_NOTICE_DASHBOARD_CRON_CODES
                .FAILED_TO_PASTE_DOC_URL_IN_LMW,
            FAILED_AT_SPLITTING_PDF = Constants.RENEWAL_NOTICE_DASHBOARD_CRON_CODES.FAILED_AT_SPLITTING_PDF,
            FAILED_TO_PARSE_POLICY_NUMBER_AND_INSURER_NAME_AFTER_SPLIT = Constants.RENEWAL_NOTICE_DASHBOARD_CRON_CODES
                .FAILED_TO_PARSE_POLICY_NUMBER_AND_INSURER_NAME_AFTER_SPLIT,
            FAILED_TO_PASTE_DOC_URL_IN_ITMS_VIA_POLICY_ID = Constants.RENEWAL_NOTICE_DASHBOARD_CRON_CODES
                .FAILED_TO_PASTE_DOC_URL_IN_ITMS_VIA_POLICY_ID,
            SUCCESSFULLY_PARSED = Constants.RENEWAL_NOTICE_DASHBOARD_CRON_CODES.SUCCESSFULLY_PARSED,
            FAILED_TO_FIND_POLICY_ID_BY_POLICY_NUMBER_OR_TICKET_ID_IN_ITMS_HEALTH = Constants
                .RENEWAL_NOTICE_DASHBOARD_CRON_CODES
                .FAILED_TO_FIND_POLICY_ID_BY_POLICY_NUMBER_OR_TICKET_ID_IN_ITMS_HEALTH,
            FAILED_TO_FIND_POLICY_ID_BY_POLICY_NUMBER_OR_TICKET_ID_IN_ITMS_MOTOR = Constants
                .RENEWAL_NOTICE_DASHBOARD_CRON_CODES
                .FAILED_TO_FIND_POLICY_ID_BY_POLICY_NUMBER_OR_TICKET_ID_IN_ITMS_MOTOR,
        }

        const data = {
            SuccessfullyParsed: 0,
            TotalReceived: 0,
            FailedToPasteDocUrlInLMW: 0,
            FailedToParsedPolicyNumberAndInsurerName: 0,
            FailedToPastedocUrlInITMS: 0,
            FailedAtSplittingPDF: 0,
            FailedToParseData: 0,
            FailedToFindPolicyIdOrTicketIDByPolicyNumberInITMS: 0,
            TotalInProcess: 0,
        };

        const cronCodeForFailedToFindPolicyIdAtITMS =
            business_type === String(Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor)
                ? cronCode.FAILED_TO_FIND_POLICY_ID_BY_POLICY_NUMBER_OR_TICKET_ID_IN_ITMS_MOTOR
                : cronCode.FAILED_TO_FIND_POLICY_ID_BY_POLICY_NUMBER_OR_TICKET_ID_IN_ITMS_HEALTH;
        try {
            const [
                TotalReceived,
                TotalInProcess,
                SuccessfullyParsed,
                FailedToPasteDocUrlInLMW,
                FailedToParsedPolicyNumberAndInsurerName,
                FailedToPastedocUrlInITMS,
                FailedAtSplittingPDF,
                FailedToParseData,
                FailedToFindPolicyIdOrTicketIDByPolicyNumberInITMS,
            ] = await Promise.all([
                this.getCount({ ...dbQuery }),
                this.getTotalInProcessingCount({ ...dbQuery }),
                this.getCount({ ...dbQuery }, cronCode.SUCCESSFULLY_PARSED),
                this.getCount({ ...dbQuery }, cronCode.FAILED_TO_PASTE_DOC_URL_IN_LMW, failed, 4),
                this.getCount(
                    { ...dbQuery },
                    cronCode.FAILED_TO_PARSE_POLICY_NUMBER_AND_INSURER_NAME_AFTER_SPLIT,
                    failed,
                    4,
                ),
                this.getCount({ ...dbQuery }, cronCode.FAILED_TO_PASTE_DOC_URL_IN_ITMS_VIA_POLICY_ID, failed, 4),
                this.getCount({ ...dbQuery }, cronCode.FAILED_AT_SPLITTING_PDF, failed),
                this.getCount({ ...dbQuery }, cronCode.FAILED_TO_PARSE_POLICY_NUMBER_AND_INSURER_NAME, failed, 4),
                this.getCount({ ...dbQuery }, cronCodeForFailedToFindPolicyIdAtITMS, failed),
            ]);

            data.TotalReceived = TotalReceived;
            data.SuccessfullyParsed = SuccessfullyParsed;
            data.FailedToPasteDocUrlInLMW = FailedToPasteDocUrlInLMW;
            data.FailedToParsedPolicyNumberAndInsurerName = FailedToParsedPolicyNumberAndInsurerName;
            data.FailedToPastedocUrlInITMS = FailedToPastedocUrlInITMS;
            data.FailedAtSplittingPDF = FailedAtSplittingPDF;
            data.FailedToParseData = FailedToParseData;
            data.TotalInProcess = TotalInProcess;
            data.FailedToFindPolicyIdOrTicketIDByPolicyNumberInITMS =
                FailedToFindPolicyIdOrTicketIDByPolicyNumberInITMS;

            console.log("data", data);
            return data;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getCount(dbQuery: any, cron_code?: number, status?: number, retry?: number): Promise<number> {
        try {
            if (cron_code) {
                dbQuery.cron_code = cron_code;
            } else {
                dbQuery.cron_code = { $ne: -1 };
            }
            if (retry !== undefined) {
                dbQuery.retry = retry;
            }
            if (status !== undefined) {
                dbQuery.status = status;
            }
            const count = await this.renewalNoticeRepository.countDocs(dbQuery);
            return count;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async fetchSpecificRNData(
        dbQuery: any,
        cron_code?: string,
        status?: string,
        retry?: string,
    ): Promise<any[]> {
        try {
            if (cron_code) {
                dbQuery.cron_code = Number(cron_code);
            } else {
                dbQuery.cron_code = { $ne: -1 };
            }

            if (status !== undefined) {
                dbQuery.status = Number(status);
            }
            if (retry !== undefined) {
                dbQuery.retry = Number(retry);
            }

            const mongooseData = await this.renewalNoticeRepository.find(dbQuery);
            return mongooseData;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getTotalInProcessingCount(query: any): Promise<number> {
        try {
            let dbQuery = JSON.parse(JSON.stringify(query));
            dbQuery = {
                ...query,
                $nor: [
                    { retry: 4 }, // Failure condition
                    { cron_code: 5 }, // Success condition
                    { cron_code: -1 }, // Redundant cases condition
                    { cron_code: 7, status: 0 }, // Failure condition(cron_code = 7 and status = 0)
                ],
            };

            const totalInProcess = await this.renewalNoticeRepository.countDocs(dbQuery);
            return totalInProcess;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getTotalRnCount(matchObj: any, groupObj: any, projectionObj: any): Promise<any[]> {
        try {
            const totalRnCountResponse = await this.renewalNoticeRepository.countDocsAggregate(
                matchObj,
                groupObj,
                projectionObj,
            );
            return totalRnCountResponse;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getTotalSuccessfulRnCount(
        rn_month: string,
        rn_year: number,
        business_type: number,
        vehicle_type?: string[],
        previous_policy_type?: string[],
    ): Promise<any[]> {
        try {
            let response: any[];
            const startDate = moment(`${rn_year}-${rn_month}-01`).startOf("month").format("YYYY-MM-DD");
            const endDate = moment(`${rn_year}-${rn_month}-01`).endOf("month").format("YYYY-MM-DD");
            const previousPolicyTypeMapped = (previous_policy_type || []).map((policyType) => {
                return Constants.POLICY_TYPE_CONSTANTS[policyType] || "";
            });

            const vehicleTypeMapped = vehicle_type.map((vehicleType) => {
                return Constants.RENEWAL_VEHICLE_TYPE[vehicleType];
            });
            if (
                previousPolicyTypeMapped.includes("comprehensive") &&
                !previousPolicyTypeMapped.includes("Comprehensive")
            ) {
                previousPolicyTypeMapped.push("Comprehensive");
            }
            if (business_type === Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor) {
                const findCondition: any = {
                    pyp_end_date: {
                        $gte: startDate,
                        $lte: endDate,
                    },
                    renewal_doc_url: { $exists: true, $nin: ["", null] },
                };
                if (vehicleTypeMapped.length) {
                    findCondition.vehicle_category = { $in: vehicleTypeMapped };
                }
                if (previousPolicyTypeMapped.length) {
                    findCondition.prev_policy_type = { $in: previousPolicyTypeMapped };
                }
                const groupObj = {
                    _id: "$previous_insurer_id",
                    count: { $sum: 1 },
                };
                const projectionObj = {
                    _id: 0,
                    insurer_id: "$_id",
                    count: 1,
                };
                response = await this.motorLeadRepository.countDocsAggregate(findCondition, groupObj, projectionObj);
            } else {
                const findCondition: any = {
                    "previous_policy_details.policy_end_date": {
                        $gte: startDate,
                        $lte: endDate,
                    },
                    renewal_doc_url: { $exists: true, $nin: ["", null] },
                };
                const groupObj = {
                    _id: "$order.order_details.1.insured_id",
                    count: { $sum: 1 },
                };
                const projectionObj = {
                    _id: 0,
                    insurer_id: "$_id",
                    count: 1,
                };
                response = await this.healthLeadRepository.countDocsAggregate(findCondition, groupObj, projectionObj);
            }
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getTotalEligibleLeads(
        rn_month: string,
        rn_year: number,
        business_type: number,
        vehicle_type?: string[],
        previous_policy_type?: string[],
    ): Promise<any[]> {
        try {
            let response: any[];
            const startDate = moment(`${rn_year}-${rn_month}-01`).startOf("month").format("YYYY-MM-DD");
            const endDate = moment(`${rn_year}-${rn_month}-01`).endOf("month").format("YYYY-MM-DD");
            const previousPolicyTypeMapped = (previous_policy_type || []).map((policyType) => {
                return Constants.POLICY_TYPE_CONSTANTS[policyType] || "";
            });
            const vehicleTypeMapped = vehicle_type.map((vehicleType) => {
                return Constants.RENEWAL_VEHICLE_TYPE[vehicleType];
            });

            if (
                previousPolicyTypeMapped.includes("comprehensive") &&
                !previousPolicyTypeMapped.includes("Comprehensive")
            ) {
                previousPolicyTypeMapped.push("Comprehensive");
            }
            if (business_type === Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor) {
                const findCondition: any = {
                    pyp_end_date: {
                        $gte: startDate,
                        $lte: endDate,
                    },
                };
                if (vehicleTypeMapped.length) {
                    findCondition.vehicle_category = { $in: vehicleTypeMapped };
                }
                if (previousPolicyTypeMapped.length) {
                    findCondition.prev_policy_type = { $in: previousPolicyTypeMapped };
                }
                const groupObj = {
                    _id: "$previous_insurer_id",
                    count: { $sum: 1 },
                };
                const projectionObj = {
                    _id: 0,
                    insurer_id: "$_id",
                    count: 1,
                };
                response = await this.motorLeadRepository.countDocsAggregate(findCondition, groupObj, projectionObj);
            } else {
                const findCondition: any = {
                    "previous_policy_details.policy_end_date": {
                        $gte: startDate,
                        $lte: endDate,
                    },
                };
                const groupObj = {
                    _id: "$order.order_details.1.insured_id",
                    count: { $sum: 1 },
                };
                const projectionObj = {
                    _id: 0,
                    insurer_id: "$_id",
                    count: 1,
                };
                response = await this.healthLeadRepository.countDocsAggregate(findCondition, groupObj, projectionObj);
            }
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    private async prepareInsurerWiseCountObject(
        totalRnCountResponse: any[],
        totalRnTaggedResponse: any[],
        totalElgibleLeadsResposeFromITMS: any[],
    ) {
        try {
            const finalResponseObj = {};

            const insurerData = new Map<number, any>();
            totalElgibleLeadsResposeFromITMS.forEach((item) => {
                const insurerId = item.insurer_id;
                if (!insurerId || Constants.INSURER_IDS_MAPPING[insurerId] === "NA") {
                    return;
                }

                const eligibleLeads = item.count;

                const existing = insurerData.get(insurerId) || {
                    insurerId,
                    insurer_name: Constants.INSURER_IDS_MAPPING[insurerId] || "NA",
                };

                existing.totalElgibleLeadsResposeFromITMS = eligibleLeads;
                insurerData.set(insurerId, existing);
            });

            totalRnCountResponse.forEach((item) => {
                const insurerId = item.insurer_id;
                const rnCount = item.count;

                const existing = insurerData.get(insurerId) || {
                    insurerId,
                    insurer_name: Constants.INSURER_IDS_MAPPING[insurerId] || "NA",
                };

                existing.totalRnCount = rnCount;
                insurerData.set(insurerId, existing);
            });

            totalRnTaggedResponse.forEach((item) => {
                const insurerId = item.insurer_id;
                const rnTaggedCount = item.count;

                const existing = insurerData.get(insurerId) || {
                    insurerId,
                    insurer_name: Constants.INSURER_IDS_MAPPING[insurerId] || "NA",
                };

                existing.totalRnTaggedCount = rnTaggedCount;
                insurerData.set(insurerId, existing);
            });

            let totalEligibleLeads = 0;
            let totalRnCount = 0;
            let totalRnTaggedCount = 0;

            insurerData.forEach((insurerData, insurerId) => {
                finalResponseObj[insurerId] = insurerData;

                totalEligibleLeads += insurerData.totalElgibleLeadsResposeFromITMS || 0;
                totalRnCount += insurerData.totalRnCount || 0;
                totalRnTaggedCount += insurerData.totalRnTaggedCount || 0;
            });

            finalResponseObj["Total"] = {
                insurerId: "Total",
                insurer_name: "Total",
                totalElgibleLeadsResposeFromITMS: totalEligibleLeads,
                totalRnCount: totalRnCount,
                totalRnTaggedCount: totalRnTaggedCount,
            };

            return Promise.resolve(finalResponseObj);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    async getMergedStatus(query: RenewalNoticeReportsDto) {
        try {
            const { start_date, end_date, business_type } = query;
            const dbQuery: any = {
                createdAt: {
                    $gte: moment(start_date).startOf("day").toDate(),
                    $lte: moment(end_date).endOf("day").toDate(),
                },
                business_type: Number(business_type),
            };
            const mergeQuery: any = {
                ...dbQuery,
                $or: [
                    {
                        cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT,
                        $or: [
                            { redundancy_reason: null },
                            { redundancy_reason: "" },
                            { redundancy_reason: { $exists: false } },
                        ],
                    },
                    { cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.PENDING_SPLIT },
                ],
            };
            const failedMergeQuery: any = {
                ...dbQuery,
                cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.PENDING_SPLIT,
                status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
            };

            const mergedFilesUploaded = await this.renewalNoticeRepository.find(mergeQuery);

            const parentFileNames = mergedFilesUploaded.filter((file) => file.file_name).map((file) => file.file_name);

            const singleFilesQuery = {
                ...dbQuery,
                parent_file_name: { $in: parentFileNames },
            };

            const mergedGroupQuery = {
                _id: "$insurer_id",
                merged_files_uploaded: { $sum: 1 },
            };

            const singleFilesGroupQuery = {
                _id: "$insurer_id",
                single_files_extracted: { $sum: 1 },
            };

            const failedMergeGroupQuery = {
                _id: "$insurer_id",
                merged_files_failed: { $sum: 1 },
            };

            const sortQuery = { _id: 1 };

            const [mergedFilesByInsurer, singleFilesByInsurer, failedMergeFilesByInsurer] = await Promise.all([
                this.renewalNoticeRepository.countDocsAggregate(mergeQuery, mergedGroupQuery, null, sortQuery),
                this.renewalNoticeRepository.countDocsAggregate(
                    singleFilesQuery,
                    singleFilesGroupQuery,
                    null,
                    sortQuery,
                ),
                this.renewalNoticeRepository.countDocsAggregate(
                    failedMergeQuery,
                    failedMergeGroupQuery,
                    null,
                    sortQuery,
                ),
            ]);
            let totalMergedFilesUploaded = 0;
            let totalSingleFilesExtracted = 0;
            let totalMergedFilesFailed = 0;
            type MergedStatusMap = {
                [insurerId: string]: IMergedStatusItem;
            };
            const result: MergedStatusMap = {};
            for (const [insurerId, insurerName] of Object.entries(Constants.INSURER_MERGE_MOTOR_ID_MAPPING)) {
                result[insurerId] = {
                    insurer: insurerName,
                    merged_files_uploaded: 0,
                    single_files_extracted: 0,
                    merged_files_failed: 0,
                };
            }

            mergedFilesByInsurer.forEach((item) => {
                const insurerId = item._id?.toString();
                if (insurerId && result[insurerId]) {
                    result[insurerId].merged_files_uploaded = item.merged_files_uploaded;
                    totalMergedFilesUploaded += item.merged_files_uploaded;
                }
            });

            singleFilesByInsurer.forEach((item) => {
                const insurerId = item._id?.toString();
                if (insurerId && result[insurerId]) {
                    result[insurerId].single_files_extracted = item.single_files_extracted;
                    totalSingleFilesExtracted += item.single_files_extracted;
                }
            });
            failedMergeFilesByInsurer.forEach((item) => {
                const insurerId = item._id?.toString();
                if (insurerId && result[insurerId]) {
                    result[insurerId].merged_files_failed = item.merged_files_failed;
                    totalMergedFilesFailed += item.merged_files_failed;
                }
            });
            result.total = {
                insurer: "Total",
                merged_files_uploaded: totalMergedFilesUploaded,
                single_files_extracted: totalSingleFilesExtracted,
                merged_files_failed: totalMergedFilesFailed,
            };
            return Promise.resolve({ status: 200, data: result });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS013", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getMotorMergedStatus(query: RenewalNoticeReportsDto, res: Response) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { start_date, end_date } = query;
            const startDate = moment(start_date).startOf("day").toDate();
            const endDate = moment(end_date).endOf("day").toDate();
            const downloadDataFindCondition = {
                createdAt: {
                    $gte: startDate,
                    $lte: endDate,
                },
                cron_code: {
                    $in: [
                        Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT,
                        Constants.RENEWAL_NOTICE_CRON_CODES.PENDING_SPLIT,
                    ],
                },

                status: {
                    $in: [
                        Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                        Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                    ],
                },
                sheet_id: { $exists: false },
            };
            const projectionObj = {
                _id: 0,
                insurer_name: 1,
                file_name: 1,
                cron_code: 1,
                status: 1,
                rn_month: 1,
                error_msg: 1,
            };
            const batchSize = Constants.DOWNLOAD_BATCH_SIZE;
            const gzip = createGzip();
            const csvStream = this.generateMergeWholeCsvStream(
                downloadDataFindCondition,
                projectionObj,
                batchSize,
                startDate,
                endDate,
            );
            await pipeline(csvStream, gzip, res).catch((err) => {
                console.error("Pipeline error:", err);
                throw new Error("Failed to process the CSV stream.");
            });
            return Promise.resolve(true);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS014", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    private async *generateMergeWholeCsvStream(
        query: any,
        projection: any,
        batchSize: number,
        startDate: Date,
        endDate: Date,
    ) {
        let processedCount = 0;
        const totalCount = await this.renewalNoticeRepository.countDocs(query);
        // const { start_date, end_date } = query;

        //CSV HEADERS
        yield "Insurer Name, Filename, Merged File Status, No of files extracted, RN Month, Failure Reason\n";
        while (processedCount < totalCount) {
            const records = await this.renewalNoticeRepository.findWithOptions(
                query,
                projection,
                processedCount,
                batchSize,
            );

            if (!records || records.length === 0) {
                console.warn("No records found for query", query);
            } else {
                for (const record of records) {
                    const insurerName = record.insurer_name || "NA";
                    const fileName = record.file_name || "NA";
                    let merged_file_status: string;
                    let singleFilesExtractedCount = 0;

                    if (record.cron_code === Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT) {
                        merged_file_status = "SUCCESS";
                        const singleFileQuery = {
                            parent_file_name: record.file_name,
                            createdAt: {
                                $gte: startDate,
                                $lte: endDate,
                            },
                        };
                        singleFilesExtractedCount = await this.renewalNoticeRepository.countDocs(singleFileQuery);
                    } else if (
                        record.cron_code === Constants.RENEWAL_NOTICE_CRON_CODES.PENDING_SPLIT &&
                        record.status === Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE
                    ) {
                        merged_file_status = "FAILED";
                    } else if (
                        record.cron_code === Constants.RENEWAL_NOTICE_CRON_CODES.PENDING_SPLIT &&
                        record.status === Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS
                    ) {
                        merged_file_status = "IN PROGRESS";
                    } else {
                        merged_file_status = "NA";
                    }

                    const rnMonth = record.rn_month || "NA";
                    const error_msg = record.error_msg || "NA";

                    yield `${insurerName},${fileName},${merged_file_status},${singleFilesExtractedCount},${rnMonth},${error_msg}\n`;
                }

                processedCount += records.length;
            }
        }
    }
    async getSheetStatus(query: RenewalNoticeReportsDto) {
        try {
            const { start_date, end_date, business_type } = query;

            const dbQuery: any = {
                createdAt: {
                    $gte: moment(start_date).startOf("day").toDate(),
                    $lte: moment(end_date).endOf("day").toDate(),
                },
                business_type: Number(business_type),
            };

            const group = {
                _id: "$insurer_id",
                docIds: { $addToSet: "$doc_id" },
                total_files_in_sheet: { $sum: 1 },
                single_files_extracted: { $sum: 1 },
                failed_leads: {
                    $sum: {
                        $cond: [{ $eq: ["$status", 2] }, 1, 0],
                    },
                },
            };

            const projection = {
                insurer_id: "$_id",
                _id: 0,
                sheet_files_uploaded: { $size: "$docIds" },
                total_files_in_sheet: 1,
                single_files_extracted: 1,
                failed_leads: 1,
            };

            const result = await this.renewalNoticeSheetUploaderRepository.countDocsAggregate(
                dbQuery,
                group,
                projection,
            );
            let totalSheetFilesUploaded = 0;
            let totalFilesInSheet = 0;
            let totalSingleFilesExtracted = 0;
            let totalFailedLeads = 0;
            const formattedResult = result.map((item) => {
                const insurerId = item.insurer_id;
                const insurerName = Constants.INSURER_IDS_MAPPING[insurerId];
                totalSheetFilesUploaded += item.sheet_files_uploaded;
                totalFilesInSheet += item.total_files_in_sheet;
                totalSingleFilesExtracted += item.single_files_extracted;
                totalFailedLeads += item.failed_leads;
                return {
                    insurer: insurerName,
                    sheet_files_uploaded: item.sheet_files_uploaded,
                    total_files_in_sheet: item.total_files_in_sheet,
                    single_files_extracted: item.single_files_extracted,
                    failed_leads: item.failed_leads,
                };
            });
            formattedResult.push({
                insurer: "Total",
                sheet_files_uploaded: totalSheetFilesUploaded,
                total_files_in_sheet: totalFilesInSheet,
                single_files_extracted: totalSingleFilesExtracted,
                failed_leads: totalFailedLeads,
            });

            return Promise.resolve({ status: 200, data: formattedResult });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS015", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
    async getMotorSheetStatus(query: RenewalNoticeReportsDto, res: Response) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { start_date, end_date } = query;
            const startDate = moment(start_date).startOf("day").toDate();
            const endDate = moment(end_date).endOf("day").toDate();
            const downloadDataFindCondition = {
                createdAt: {
                    $gte: startDate,
                    $lte: endDate,
                },
            };
            const group = {
                _id: {
                    insurer_id: "$insurer_id",
                    doc_id: "$doc_id",
                },
                insurer_name: { $first: "$insurer_name" },
                sheet_name: { $first: "$sheet_name" },
                total_files_in_sheet: { $sum: 1 },
                single_files_extracted: { $sum: 1 },
                failed_leads: {
                    $sum: {
                        $cond: [{ $eq: ["$status", 2] }, 1, 0],
                    },
                },
                rn_month: { $first: "$rn_month" },
                error_message: { $first: "$error_message" },
                has_in_progress: {
                    $max: { $cond: [{ $eq: ["$status", 0] }, 1, 0] },
                },
                all_failed: {
                    $min: { $cond: [{ $eq: ["$status", 2] }, 1, 0] },
                },
            };

            const projection = {
                _id: 0,
                insurer_id: "$_id.insurer_id",
                doc_id: "$_id.doc_id",
                insurer_name: 1,
                sheet_name: 1,
                total_files_in_sheet: 1,
                single_files_extracted: 1,
                failed_leads: 1,
                rn_month: 1,
                error_message: 1,
                status: {
                    $cond: [
                        { $eq: ["$has_in_progress", 1] },
                        "IN_PROGRESS",
                        {
                            $cond: [{ $eq: ["$all_failed", 1] }, "FAILED", "SUCCESS"],
                        },
                    ],
                },
            };

            const batchSize = Constants.DOWNLOAD_BATCH_SIZE;
            const gzip = createGzip();
            const csvStream = this.generateSheetWholeCsvStream(downloadDataFindCondition, group, projection, batchSize);
            await pipeline(csvStream, gzip, res).catch((err) => {
                console.error("Pipeline error:", err);
                throw new Error("Failed to process the CSV stream.");
            });
            return Promise.resolve(true);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS016", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async *generateSheetWholeCsvStream(query: any, group: any, projection: any, batchSize: number) {
        try {
            //CSV header
            yield "Insurer Name,Filename,Sheet File Status,Total Files in Sheet,No of Single Files Extracted,Single Files Failed,RN Month,Failure Reason\n";

            let hasMoreRecords = true;
            let processedCount = 0;
            while (hasMoreRecords) {
                const records = await this.renewalNoticeSheetUploaderRepository.countDocsAggregate(
                    query,
                    group,
                    projection,
                    "",
                    processedCount,
                    batchSize,
                );
                if (!records.length) {
                    hasMoreRecords = false;
                    continue;
                }

                for (const record of records) {
                    const insurerName = record.insurer_name || "NA";
                    const fileName = record.sheet_name || "NA";

                    const totalFilesInSheet = record.total_files_in_sheet || 0;
                    const singleFilesExtracted = record.single_files_extracted || 0;
                    const singleFilesFailed = record.failed_leads || 0;
                    const rnMonth = record.rn_month || "NA";
                    const errorMsg = record.error_message || "NA";
                    yield `${insurerName},${fileName},${record.status},${totalFilesInSheet},${singleFilesExtracted},${singleFilesFailed},${rnMonth},${errorMsg}\n`;
                }

                processedCount += records.length;
            }
        } catch (error) {
            console.error("Error generating CSV stream:", error);
            yield "Error generating report. Please try again later.\n";
        }
    }
    async getBusinessDashboardDownloadDataCompress(query: any, res: Response) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { rn_month, rn_year, business_type } = query;
            const startDate = moment(`${rn_year}-${rn_month}-01`, "YYYY-MMM-DD").startOf("month").format("YYYY-MM-DD");
            const endDate = moment(`${rn_year}-${rn_month}-01`, "YYYY-MMM-DD").endOf("month").format("YYYY-MM-DD");
            const vehicleType = query?.vehicle_type || undefined;
            const previousPolicyType = query?.previous_policy_type || undefined;
            const vehicleTypeArray = vehicleType
                ? vehicleType.toLowerCase() !== "0"
                    ? vehicleType.split(",")
                    : []
                : [];
            const previousPolicyTypeArray = previousPolicyType
                ? typeof previousPolicyType === "string" && previousPolicyType.toLowerCase() !== "all"
                    ? previousPolicyType.split(",")
                    : []
                : [];
            const previousPolicyTypeMapped = (previousPolicyTypeArray || []).map((policyType) => {
                return Constants.POLICY_TYPE_CONSTANTS[policyType] || "";
            });
            const vehicleTypeMapped = vehicleTypeArray.map((vehicleType) => {
                return Constants.RENEWAL_VEHICLE_TYPE[vehicleType];
            });

            if (
                previousPolicyTypeMapped.includes("comprehensive") &&
                !previousPolicyTypeMapped.includes("Comprehensive")
            ) {
                previousPolicyTypeMapped.push("Comprehensive");
            }

            const motorDbQuery: any = {
                pyp_end_date: {
                    $gte: startDate,
                    $lte: endDate,
                },
            };
            if (vehicleTypeMapped.length) {
                motorDbQuery.vehicle_category = { $in: vehicleTypeMapped };
            }
            if (previousPolicyTypeMapped.length) {
                motorDbQuery.prev_policy_type = { $in: previousPolicyTypeMapped };
            }

            const healthDbQuery: any = {
                "previous_policy_details.policy_end_date": {
                    $gte: startDate,
                    $lte: endDate,
                },
            };

            const motorProjection = {
                itms_ticket_id: 1,
                previous_insurer_name: 1,
                dealer_id: 1,
                prev_policy_number: 1,
                registration_number: 1,
                prev_policy_type: 1,
                vehicle_category: 1,
                renewal_doc_url: 1,
            };
            const healthProjection = {
                itms_ticket_id: 1,
                "order.order_details.1.insurer_name": 1,
                "creationData.dealer_id": 1,
                "previous_policy_details.policy_number": 1,
                renewal_doc_url: 1,
            };

            const batchSize = 10000;
            const gzip = createGzip(); // Gzip compression stream
            let csvStream;
            if (business_type === Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor) {
                csvStream = this.generateBusinessMotorCsvStream(motorDbQuery, motorProjection, batchSize);
            } else {
                csvStream = this.generateBusinessHealthCsvStream(healthDbQuery, healthProjection, batchSize);
            }

            await pipeline(csvStream, gzip, res).catch((err) => {
                console.error("Pipeline error:", err);
                throw new Error("Failed to process the CSV stream.");
            });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getErrorResponseWithBody(
                    500,
                    "RNRS0017",
                    MessageConstants.SOMETHING_WENT_WRONG,
                    JSON.stringify(err),
                    MessageConstants.SOMETHING_WENT_WRONG,
                ),
            );
        }
    }
    private async *generateBusinessMotorCsvStream(query: any, projection: any, batchSize: number) {
        let processedCount = 0;
        const totalCount = await this.motorLeadRepository.countDocuments(query);
        const escapeCSV = (value: any) => {
            if (value == null) return "";
            const str = String(value);
            if (str.includes(",") || str.includes('"') || str.includes("\n")) {
                return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
        };

        yield "ITMS Request Id,Insurer Name,Success,Dealer Code,Policy No,Registration No,Policy Type,Vehicle Type\n";
        while (processedCount < totalCount) {
            const records = await this.motorLeadRepository.findWithOptions(
                query,
                projection,
                processedCount,
                batchSize,
            );

            if (!records || records.length === 0) {
                console.warn("No records found for query", query);
            } else {
                for (const record of records) {
                    const line =
                        [
                            escapeCSV(record.itms_ticket_id),
                            escapeCSV(record.previous_insurer_name),
                            record.renewal_doc_url ? "Yes" : "No",
                            escapeCSV(record.dealer_id),
                            escapeCSV(record.prev_policy_number),
                            escapeCSV(record.registration_number),
                            escapeCSV(record.prev_policy_type),
                            escapeCSV(record.vehicle_category),
                        ].join(",") + "\n";

                    yield line;
                }
                processedCount += batchSize;
            }
        }
    }
    private async *generateBusinessHealthCsvStream(query: any, projection: any, batchSize: number) {
        let processedCount = 0;
        const totalCount = await this.healthLeadRepository.countDocuments(query);
        const escapeCSV = (value: any) => {
            if (value == null) return "";
            const str = String(value);
            if (str.includes(",") || str.includes('"') || str.includes("\n")) {
                return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
        };

        yield "ITMS Request Id,Insurer Name,Success,Dealer Code,Policy No\n";
        while (processedCount < totalCount) {
            const records = await this.healthLeadRepository.findWithOptions(
                query,
                projection,
                processedCount,
                batchSize,
            );
            if (!records || records.length === 0) {
                console.warn("No records found for query", query);
            } else {
                for (const record of records) {
                    const line =
                        [
                            escapeCSV(record.itms_ticket_id),
                            escapeCSV(record.order.order_details[1].insurer_name),
                            record.renewal_doc_url ? "Yes" : "No",
                            escapeCSV(record.creationData.dealer_id),
                            escapeCSV(record.previous_policy_details.policy_number),
                        ].join(",") + "\n";

                    yield line;
                }
                processedCount += batchSize;
            }
        }
    }
}
