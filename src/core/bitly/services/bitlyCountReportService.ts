import { Injectable } from "@nestjs/common";
import moment from "moment";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { BitlyCountReportRepository } from "../repositories/bitlyCountReport.repository";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { ReportService } from "src/core/itms/services/report.service";
import { BitlyCountReportResponse } from "../interfaces/bitly.interface";
import { createGzip } from "zlib";
import { pipeline as originalPipeline } from "stream";
import { promisify } from "util";
import { BitlyRepository } from "../repositories/bitly.repository";

const pipeline = promisify(originalPipeline);

@Injectable()
export class BitlyCountReportService {
    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly bitlyCountReportRepository: BitlyCountReportRepository,
        private readonly reportService: ReportService,
        private readonly bitlyRepository: BitlyRepository,
    ) {}

    public async updateBitlyCounts(productType: string) {
        try {
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                await this.processMotorBitlyCounts();
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                await this.processHealthBitlyCounts();
            }
            return Promise.resolve({ status: 200, message: "Data Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async processMotorBitlyCounts() {
        try {
            const threeMonthDateRange = this.fillDateObjectForLeadPushReports();
            for (const { startDate, endDate } of Object.values(threeMonthDateRange) as {
                startDate: string;
                endDate: string;
            }[]) {
                try {
                    const aggregatedSourceResults = [];
                    for (const source of Object.values(Constants.businessSource)) {
                        const result = await this.prepareMotorBitlyData(startDate, endDate, source);
                        aggregatedSourceResults.push(result);
                    }
                    const requestQuery = {
                        startDate,
                        endDate,
                    };
                    const itmsLeadPushData = await this.reportService.getLeadPushCount(
                        requestQuery,
                        Constants.PRODUCT_TYPE_MAPPING.motor,
                    );
                    await this.upsertMotorCountObjects(
                        startDate,
                        endDate,
                        aggregatedSourceResults,
                        itmsLeadPushData.data,
                    );
                } catch (e) {
                    continue;
                }
            }
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async processHealthBitlyCounts() {
        try {
            const threeMonthDateRange = this.fillDateObjectForLeadPushReports();
            for (const { startDate, endDate } of Object.values(threeMonthDateRange) as {
                startDate: string;
                endDate: string;
            }[]) {
                try {
                    const aggregatedSourceResults = [];
                    for (const source of Object.values(Constants.businessSource)) {
                        const result = await this.prepareHealthBitlyData(startDate, endDate, source);
                        aggregatedSourceResults.push(result);
                    }
                    const requestQuery = {
                        startDate,
                        endDate,
                    };
                    const itmsLeadPushData = await this.reportService.getLeadPushCount(
                        requestQuery,
                        Constants.PRODUCT_TYPE_MAPPING.health,
                    );
                    await this.upsertHealthCountObjects(
                        startDate,
                        endDate,
                        aggregatedSourceResults,
                        itmsLeadPushData.data,
                    );
                } catch (e) {
                    continue;
                }
            }
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private fillDateObjectForLeadPushReports() {
        const threeMonthDateRange = {};
        for (let i = 0; i <= 2; i++) {
            const monthMoment = moment().add(i, "month");
            threeMonthDateRange[i] = {
                startDate: monthMoment.clone().startOf("month").format("YYYY-MM-DD"),
                endDate: monthMoment.clone().endOf("month").format("YYYY-MM-DD"),
            };
        }
        return threeMonthDateRange;
    }

    public async prepareMotorBitlyData(startDate: string, endDate: string, source: string) {
        try {
            const matchObj: any = {
                pyp_end_date: { $gte: startDate, $lte: endDate },
            };
            if (source === Constants.businessSource.FUSION) {
                matchObj.sub_source = Constants.businessSource.FUSION;
            } else if (source === Constants.businessSource.B2C) {
                matchObj.eligibleForLMS = true;
                matchObj.sub_source = { $ne: Constants.businessSource.FUSION };
            } else {
                matchObj.eligibleForLMS = false;
                matchObj.sub_source = { $ne: Constants.businessSource.FUSION };
            }

            const groupObj = {
                _id: {
                    prev_policy_type: "$prev_policy_type",
                    vehicle_category: "$vehicle_category",
                    previous_insurer_id: "$previous_insurer_id",
                },
                total_rs_leads: { $sum: 1 },
                total_leads_with_bitly: {
                    $sum: {
                        $cond: [
                            {
                                $gt: [{ $strLenCP: { $ifNull: ["$bitly_url", ""] } }, 0],
                            },
                            1,
                            0,
                        ],
                    },
                },
                total_leads_without_bitly_upload: {
                    $sum: {
                        $cond: {
                            if: {
                                $or: [
                                    { $eq: ["$bitly_status.uploaded.status", null] },
                                    { $eq: ["$bitly_status.uploaded.status", ""] },
                                    {
                                        $eq: [
                                            "$bitly_status.uploaded.status",
                                            Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED,
                                        ],
                                    },
                                    { $not: ["$bitly_status.uploaded.status"] },
                                ],
                            },
                            then: 1,
                            else: 0,
                        },
                    },
                },
                total_leads_without_bitly_autogenrated: {
                    $sum: {
                        $cond: {
                            if: {
                                $or: [
                                    { $eq: ["$bitly_status.auto_generated.status", ""] },
                                    { $eq: ["$bitly_status.auto_generated.status", null] },
                                    {
                                        $eq: [
                                            "$bitly_status.auto_generated.status",
                                            Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED,
                                        ],
                                    },
                                    { $not: ["$bitly_status.auto_generated.status"] },
                                ],
                            },
                            then: 1,
                            else: 0,
                        },
                    },
                },
                bitly_upload_with_failure: {
                    $sum: {
                        $cond: {
                            if: {
                                $eq: ["$bitly_status.uploaded.status", Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED],
                            },
                            then: 1,
                            else: 0,
                        },
                    },
                },
            };

            const projectObj = {
                _id: 0,
                prev_policy_type: "$_id.prev_policy_type",
                vehicle_category: "$_id.vehicle_category",
                previous_insurer_id: "$_id.previous_insurer_id",
                total_rs_leads: 1,
                total_leads_with_bitly: 1,
                total_leads_without_bitly_upload: 1,
                total_leads_without_bitly: {
                    $subtract: ["$total_rs_leads", "$total_leads_with_bitly"],
                },
                total_leads_without_bitly_autogenrated: 1,
                bitly_upload_with_failure: 1,
            };

            const resp = await this.motorLeadRepository.countDocsAggregate(matchObj, groupObj, projectObj);
            return { [source]: resp };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async upsertMotorCountObjects(startdate: string, endDate: string, data: any, itmsData: any) {
        try {
            const year = moment(startdate).format("YYYY");
            const month = moment(startdate).format("MMMM").toLowerCase();
            const existingDocArray = [];
            const insertArray = [];
            for (const item of data) {
                const sourceKey = Object.keys(item)[0];
                const records = item[sourceKey];

                if (Array.isArray(records) && records.length > 0) {
                    for (const record of records) {
                        const {
                            total_rs_leads,
                            total_leads_with_bitly,
                            total_leads_without_bitly,
                            total_leads_without_bitly_upload,
                            total_leads_without_bitly_autogenrated,
                            bitly_upload_with_failure,
                            previous_insurer_id: insurer_id,
                            prev_policy_type: policy_type,
                            vehicle_category,
                        } = record;

                        const policyTypeMapped =
                            Constants.LEAD_PUSH_REPORT.POLICY_TYPE_MAPPING[policy_type.charAt(0).toLowerCase()];

                        const countObj: any = {
                            year,
                            month,
                            insurer_id,
                            policy_type: policyTypeMapped,
                            product_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                            vehicle_type: Constants.vehicleCategoryMapping[vehicle_category.toLowerCase()],
                            total_rs_leads,
                            total_leads_with_bitly,
                            total_leads_without_bitly,
                            total_leads_without_bitly_upload,
                            total_leads_without_bitly_autogenrated,
                            bitly_upload_with_failure,
                            source: sourceKey,
                            itms_total_leads: 0,
                        };

                        const existingDoc = existingDocArray.find(
                            (doc) =>
                                doc.year === countObj.year &&
                                doc.month === countObj.month &&
                                doc.insurer_id === countObj.insurer_id &&
                                doc.source === countObj.sourceKey &&
                                doc.product_type === countObj.motor &&
                                doc.policy_type === countObj.policy_type &&
                                doc.vehicle_type === countObj.vehicle_type,
                        );
                        if (existingDoc) {
                            existingDoc.total_rs_leads += countObj.total_rs_leads;
                            existingDoc.total_leads_with_bitly += countObj.total_leads_with_bitly;
                            existingDoc.total_leads_without_bitly += countObj.total_leads_without_bitly;
                            existingDoc.total_leads_without_bitly_upload += countObj.total_leads_without_bitly_upload;
                            existingDoc.total_leads_without_bitly_autogenrated +=
                                countObj.total_leads_without_bitly_autogenrated;
                            existingDoc.bitly_upload_with_failure += countObj.bitly_upload_with_failure;
                        } else {
                            existingDocArray.push(countObj);
                        }
                    }
                }
            }

            for (const sourceKey in itmsData) {
                const sourceData = itmsData[sourceKey];

                for (const row of sourceData) {
                    const { insurer_id, policy_type, vehicle_type, count } = row;

                    const policyTypeMapped =
                        Constants.LEAD_PUSH_REPORT.POLICY_TYPE_MAPPING[policy_type.charAt(0).toLowerCase()];

                    const existingDoc = existingDocArray.find(
                        (doc) =>
                            doc.year === year &&
                            doc.month === month &&
                            doc.insurer_id === insurer_id &&
                            doc.source === Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING[sourceKey] &&
                            doc.product_type === Constants.PRODUCT_TYPE_MAPPING.motor &&
                            doc.policy_type === policyTypeMapped &&
                            doc.vehicle_type === vehicle_type,
                    );

                    if (existingDoc) {
                        existingDoc.itms_total_leads += Number(count);
                    } else {
                        existingDocArray.push({
                            year,
                            month,
                            insurer_id,
                            policy_type: policyTypeMapped,
                            product_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                            vehicle_type,
                            total_rs_leads: 0,
                            total_leads_with_bitly: 0,
                            total_leads_without_bitly: 0,
                            total_leads_without_bitly_upload: 0,
                            total_leads_without_bitly_autogenrated: 0,
                            bitly_upload_with_failure: 0,
                            source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING[sourceKey],
                            itms_total_leads: Number(count),
                        });
                    }
                }
            }

            for (const existingDoc of existingDocArray) {
                const objectFindCondition = {
                    year: existingDoc.year,
                    month: existingDoc.month,
                    insurer_id: existingDoc.insurer_id,
                    source: existingDoc.source,
                    product_type: existingDoc.product_type,
                    policy_type: existingDoc.policy_type,
                    vehicle_type: existingDoc.vehicle_type,
                };
                const docInCollection = await this.bitlyCountReportRepository.find(objectFindCondition, {});

                if (docInCollection.length) {
                    const updateObj = {
                        $set: {
                            total_rs_leads: existingDoc.total_rs_leads,
                            total_leads_with_bitly: existingDoc.total_leads_with_bitly,
                            total_leads_without_bitly: existingDoc.total_leads_without_bitly,
                            total_leads_without_bitly_upload: existingDoc.total_leads_without_bitly_upload,
                            total_leads_without_bitly_autogenrated: existingDoc.total_leads_without_bitly_autogenrated,
                            bitly_upload_with_failure: existingDoc.bitly_upload_with_failure,
                            itms_total_leads: existingDoc.itms_total_leads,
                        },
                    };

                    await this.bitlyCountReportRepository.update(docInCollection[0]._id, updateObj);
                } else {
                    insertArray.push(existingDoc);
                }
            }
            if (insertArray.length > 0) {
                await this.bitlyCountReportRepository.create(insertArray);
            }
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async prepareHealthBitlyData(startDate: string, endDate: string, source: string) {
        try {
            const matchObj: any = {
                "previous_policy_details.policy_end_date": {
                    $gte: startDate,
                    $lte: endDate,
                },
            };

            if (source === Constants.businessSource.B2C) {
                matchObj["creationData.sub_source"] = { $ne: "FUSION" };
                matchObj["$and"] = [{ lms_lead_id: { $exists: true } }, { lms_lead_id: { $ne: 0 } }];
            } else if (source === Constants.businessSource.FUSION) {
                matchObj["creationData.sub_source"] = "FUSION";
            } else if (source === Constants.businessSource.B2B) {
                matchObj["creationData.sub_source"] = { $ne: "FUSION" };
                matchObj["$or"] = [{ lms_lead_id: { $exists: false } }, { lms_lead_id: 0 }];
            }

            const groupObj = {
                _id: {
                    previous_insurer_id: "$order.order_details.1.insured_id",
                },
                total_rs_leads: { $sum: 1 },
                total_leads_with_bitly: {
                    $sum: {
                        $cond: [
                            {
                                $gt: [{ $strLenCP: { $ifNull: ["$bitly_url", ""] } }, 0],
                            },
                            1,
                            0,
                        ],
                    },
                },
                total_leads_without_bitly_upload: {
                    $sum: {
                        $cond: {
                            if: {
                                $or: [
                                    { $eq: ["$bitly_status.uploaded.status", null] },
                                    { $eq: ["$bitly_status.uploaded.status", ""] },
                                    {
                                        $eq: [
                                            "$bitly_status.uploaded.status",
                                            Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED,
                                        ],
                                    },
                                    { $not: ["$bitly_status.uploaded.status"] },
                                ],
                            },
                            then: 1,
                            else: 0,
                        },
                    },
                },
                total_leads_without_bitly_autogenrated: {
                    $sum: {
                        $cond: {
                            if: {
                                $or: [
                                    { $eq: ["$bitly_status.auto_generated.status", ""] },
                                    { $eq: ["$bitly_status.auto_generated.status", null] },
                                    {
                                        $eq: [
                                            "$bitly_status.auto_generated.status",
                                            Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED,
                                        ],
                                    },
                                    { $not: ["$bitly_status.auto_generated.status"] },
                                ],
                            },
                            then: 1,
                            else: 0,
                        },
                    },
                },
                bitly_upload_with_failure: {
                    $sum: {
                        $cond: {
                            if: {
                                $eq: ["$bitly_status.uploaded.status", Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED],
                            },
                            then: 1,
                            else: 0,
                        },
                    },
                },
            };

            const projectObj = {
                _id: 0,
                previous_insurer_id: "$_id.previous_insurer_id",
                total_rs_leads: 1,
                total_leads_with_bitly: 1,
                total_leads_without_bitly_upload: 1,
                total_leads_without_bitly: {
                    $subtract: ["$total_rs_leads", "$total_leads_with_bitly"],
                },
                total_leads_without_bitly_autogenrated: 1,
                bitly_upload_with_failure: 1,
            };

            const resp = await this.healthLeadRepository.countDocsAggregate(matchObj, groupObj, projectObj);
            return { [source]: resp };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async upsertHealthCountObjects(startdate: string, endDate: string, data: any, itmsData: any) {
        try {
            const year = moment(startdate).format("YYYY");
            const month = moment(startdate).format("MMMM").toLowerCase();
            const existingDocArray = [];
            const insertArray = [];
            for (const item of data) {
                const sourceKey = Object.keys(item)[0];
                const records = item[sourceKey];

                if (Array.isArray(records) && records.length > 0) {
                    for (const record of records) {
                        const {
                            total_rs_leads,
                            total_leads_with_bitly,
                            total_leads_without_bitly,
                            total_leads_without_bitly_upload,
                            total_leads_without_bitly_autogenrated,
                            bitly_upload_with_failure,
                            previous_insurer_id: insurer_id,
                        } = record;

                        const countObj: any = {
                            year,
                            month,
                            insurer_id,
                            product_type: Constants.PRODUCT_TYPE_MAPPING.health,
                            total_rs_leads,
                            total_leads_with_bitly,
                            total_leads_without_bitly,
                            total_leads_without_bitly_upload,
                            total_leads_without_bitly_autogenrated,
                            bitly_upload_with_failure,
                            source: sourceKey,
                            itms_total_leads: 0,
                        };
                        const existingDoc = existingDocArray.find(
                            (doc) =>
                                doc.year === countObj.year &&
                                doc.month === countObj.month &&
                                doc.insurer_id === countObj.insurer_id &&
                                doc.source === countObj.sourceKey &&
                                doc.product_type === countObj.product_type,
                        );
                        if (existingDoc) {
                            existingDoc.total_rs_leads += countObj.total_rs_leads;
                            existingDoc.total_leads_with_bitly += countObj.total_leads_with_bitly;
                            existingDoc.total_leads_without_bitly += countObj.total_leads_without_bitly;
                            existingDoc.total_leads_without_bitly_upload += countObj.total_leads_without_bitly_upload;
                            existingDoc.total_leads_without_bitly_autogenrated +=
                                countObj.total_leads_without_bitly_autogenrated;
                            existingDoc.bitly_upload_with_failure += countObj.bitly_upload_with_failure;
                        } else {
                            existingDocArray.push(countObj);
                        }
                    }
                }
            }

            for (const sourceKey in itmsData) {
                const sourceData = itmsData[sourceKey];

                for (const row of sourceData) {
                    const { insurer_id, eligibleLeadCount: count } = row;

                    const existingDoc = existingDocArray.find(
                        (doc) =>
                            doc.year === year &&
                            doc.month === month &&
                            doc.insurer_id === insurer_id &&
                            doc.source === Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING[sourceKey] &&
                            doc.product_type === Constants.PRODUCT_TYPE_MAPPING.health,
                    );

                    if (existingDoc) {
                        existingDoc.itms_total_leads += Number(count) ? Number(count) : 0;
                    } else {
                        existingDocArray.push({
                            year,
                            month,
                            insurer_id,
                            product_type: Constants.PRODUCT_TYPE_MAPPING.health,
                            total_rs_leads: 0,
                            total_leads_with_bitly: 0,
                            total_leads_without_bitly: 0,
                            total_leads_without_bitly_upload: 0,
                            total_leads_without_bitly_autogenrated: 0,
                            bitly_upload_with_failure: 0,
                            source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING[sourceKey],
                            itms_total_leads: Number(count) ? Number(count) : 0,
                        });
                    }
                }
            }

            for (const existingDoc of existingDocArray) {
                const objectFindCondition = {
                    year: existingDoc.year,
                    month: existingDoc.month,
                    insurer_id: existingDoc.insurer_id,
                    source: existingDoc.source,
                    product_type: existingDoc.product_type,
                };
                const docInCollection = await this.bitlyCountReportRepository.find(objectFindCondition, {});

                if (docInCollection.length) {
                    const updateObj = {
                        $set: {
                            total_rs_leads: existingDoc.total_rs_leads,
                            total_leads_with_bitly: existingDoc.total_leads_with_bitly,
                            total_leads_without_bitly: existingDoc.total_leads_without_bitly,
                            total_leads_without_bitly_upload: existingDoc.total_leads_without_bitly_upload,
                            total_leads_without_bitly_autogenrated: existingDoc.total_leads_without_bitly_autogenrated,
                            bitly_upload_with_failure: existingDoc.bitly_upload_with_failure,
                            itms_total_leads: existingDoc.itms_total_leads,
                        },
                    };

                    await this.bitlyCountReportRepository.update(docInCollection[0]._id, updateObj);
                } else {
                    insertArray.push(existingDoc);
                }
            }
            if (insertArray.length > 0) {
                await this.bitlyCountReportRepository.create(insertArray);
            }
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async fetchBitlyCounts(productType, query) {
        try {
            const findCondition: any = {
                product_type: productType.toLowerCase(),
                month: query.month,
                year: query.year,
            };

            if (query.source.toLowerCase() !== "all") {
                findCondition.source = query.source;
            }
            if (query?.policy_type.toLowerCase() !== "all" && productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                findCondition.policy_type = query.policy_type;
            }
            if (query?.vehicle_type.toLowerCase() !== "0" && productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                findCondition.vehicle_type = query.vehicle_type;
            }
            const bitlyCountReports = await this.bitlyCountReportRepository.find(findCondition, {});

            const startDate = moment(`${query.year}-${query.month}-01`, "YYYY-MMMM-DD").startOf("month").toDate();
            const endDate = moment(`${query.year}-${query.month}-01`, "YYYY-MMMM-DD").endOf("month").toDate();
            const progressCountCondition = {
                status: {
                    $in: [
                        Constants.BITLY_CONFIG.BITLY_STATUS_CODE.UNPICKED,
                        Constants.BITLY_CONFIG.BITLY_STATUS_CODE.IN_PROCESS,
                    ],
                },
                createdAt: {
                    $gte: startDate,
                    $lte: endDate,
                },
                lob: productType,
            };
            const inProgressBitlyCounts = await this.bitlyRepository.countDocuments(progressCountCondition);
            const formattedResponse = this.formatResponse(bitlyCountReports, inProgressBitlyCounts, productType);
            return formattedResponse;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private formatResponse(data, inProgressBitlyCounts: number, productType: string) {
        const result: BitlyCountReportResponse = {};

        for (const insurerId of Object.keys(Constants.INSURER_IDS_MAPPING)) {
            result[insurerId] = {
                itms_total_leads: 0,
                total_rs_leads: 0,
                total_leads_with_bitly: 0,
                total_leads_without_bitly: 0,
                total_leads_without_bitly_upload: 0,
                total_leads_without_bitly_autogenrated: 0,
                bitly_upload_with_failure: 0,
            };
        }

        data.forEach((row) => {
            if (!row?.insurer_id) {
                return;
            }
            const insurerId = row.insurer_id.toString();

            if (!result[insurerId]) {
                result[insurerId] = {
                    itms_total_leads: 0,
                    total_rs_leads: 0,
                    total_leads_with_bitly: 0,
                    total_leads_without_bitly: 0,
                    total_leads_without_bitly_upload: 0,
                    total_leads_without_bitly_autogenrated: 0,
                    bitly_upload_with_failure: 0,
                };
            }

            result[insurerId].itms_total_leads += row.itms_total_leads || 0;
            result[insurerId].total_rs_leads += row.total_rs_leads || 0;
            result[insurerId].total_leads_with_bitly += row.total_leads_with_bitly || 0;
            result[insurerId].total_leads_without_bitly += row.total_leads_without_bitly || 0;
            result[insurerId].total_leads_without_bitly_upload += row.total_leads_without_bitly_upload || 0;
            result[insurerId].total_leads_without_bitly_autogenrated += row.total_leads_without_bitly_autogenrated || 0;
            result[insurerId].bitly_upload_with_failure += row.bitly_upload_with_failure || 0;
        });

        const totalRow: BitlyCountReportResponse = {
            itms_total_leads: 0,
            total_rs_leads: 0,
            total_leads_with_bitly: 0,
            total_leads_without_bitly: 0,
            total_leads_without_bitly_upload: 0,
            total_leads_without_bitly_autogenrated: 0,
            bitly_upload_with_failure: 0,
            bitly_upload_with_progress: inProgressBitlyCounts,
        };

        Object.entries(result).forEach(([key, entry]) => {
            totalRow.itms_total_leads += entry.itms_total_leads;
            totalRow.total_rs_leads += entry.total_rs_leads;
            totalRow.total_leads_with_bitly += entry.total_leads_with_bitly;
            totalRow.total_leads_without_bitly += entry.total_leads_without_bitly;
            totalRow.total_leads_without_bitly_upload += entry.total_leads_without_bitly_upload;
            if (Constants.BITLY_AUTOGEN_INSURERS[productType].includes(key)) {
                totalRow.total_leads_without_bitly_autogenrated += entry.total_leads_without_bitly_autogenrated;
            }
            totalRow.bitly_upload_with_failure += entry.bitly_upload_with_failure;
        });

        result["total"] = totalRow;
        return result;
    }

    public async dataDump(productType, query, res) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { month, year, source, vehicle_type, policy_type } = query;

            const startDate = moment(`${month} ${year}`, "MMMM YYYY").startOf("month").format("YYYY-MM-DD");
            const endDate = moment(`${month} ${year}`, "MMMM YYYY").endOf("month").format("YYYY-MM-DD");
            const motorDownloadDataFindCondition = {
                ...(source !== "ALL"
                    ? source === Constants.businessSource.B2C
                        ? { eligibleForLMS: true, sub_source: { $ne: Constants.businessSource.FUSION } }
                        : source === Constants.businessSource.B2B
                        ? { eligibleForLMS: false, sub_source: { $ne: Constants.businessSource.FUSION } }
                        : { sub_source: Constants.businessSource.FUSION }
                    : {}),
                pyp_end_date: {
                    $gte: startDate,
                    $lte: endDate,
                },
                ...(vehicle_type !== "0"
                    ? {
                          vehicle_category:
                              vehicle_type === "2"
                                  ? "car"
                                  : vehicle_type === "1"
                                  ? "bike"
                                  : Constants.RENEWAL_VEHICLE_TYPE[vehicle_type],
                      }
                    : {}),
                ...(policy_type !== "all"
                    ? { renewal_policy_type: Constants.POLICY_TYPE_MINI_MAPPING[policy_type] }
                    : {}),
            };

            const B2BSourceListarray = Object.entries(Constants.source)
                .filter(([key]) => key !== Constants.businessSource.B2C)
                .map(([, value]) => value);
            const healthDownloadDataFindCondition = {
                ...(source !== "ALL"
                    ? source === Constants.businessSource.B2C
                        ? {
                              "creationData.source": Constants.businessSource.B2C,
                              "creationData.sub_source": { $ne: Constants.businessSource.FUSION },
                          }
                        : source === Constants.businessSource.B2B
                        ? {
                              "creationData.source": { $in: B2BSourceListarray },
                              "creationData.sub_source": { $ne: Constants.businessSource.FUSION },
                          }
                        : { "creationData.sub_source": Constants.businessSource.FUSION }
                    : {}),

                "previous_policy_details.policy_end_date": {
                    $gte: startDate,
                    $lte: endDate,
                },
            };

            let csvStream;
            const batchSize = Constants.DOWNLOAD_BATCH_SIZE;
            const gzip = createGzip();

            const motorProjectionObj = {
                _id: 0,
                itms_ticket_id: 1,
                prev_policy_number: 1,
                previous_insurer_name: 1,
                renewal_policy_type: 1,
                prev_policy_type: 1,
                vehicle_category: 1,
                dealer_id: 1,
                registration_number: 1,
                bitly_url: 1,
                bitly_status: 1,
            };

            const healthProjectionObj = {
                _id: 0,
                itms_ticket_id: 1,
                "previous_policy_details.policy_number": 1,
                "creationData.dealer_id": 1,
                "order.order_details.1.insurer_name": 1,
                bitly_url: 1,
                bitly_status: 1,
            };

            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                csvStream = this.generateCsvStream(
                    motorDownloadDataFindCondition,
                    motorProjectionObj,
                    batchSize,
                    Constants.PRODUCT_TYPE_MAPPING.motor,
                );
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                csvStream = this.generateCsvStream(
                    healthDownloadDataFindCondition,
                    healthProjectionObj,
                    batchSize,
                    Constants.PRODUCT_TYPE_MAPPING.health,
                );
            }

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
                ResponseFormatter.getFormattedError("BCRS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async *generateCsvStream(query: any, projection: any, batchSize: number, productType: string) {
        let processedCount = 0;
        let totalCount;
        if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
            totalCount = await this.motorLeadRepository.countDocuments(query);
        } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
            totalCount = await this.healthLeadRepository.countDocuments(query);
        }

        while (processedCount < totalCount) {
            const escapeCsv = (value: any) => {
                if (value == null) return "";
                const str = String(value);
                if (str.includes(",") || str.includes('"') || str.includes("\n")) {
                    return `"${str.replace(/"/g, '""')}"`;
                }
                return str;
            };
            let records;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                records = await this.motorLeadRepository.find(query, projection, {}, processedCount, batchSize);
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                records = await this.healthLeadRepository.find(query, projection, {}, processedCount, batchSize);
            }

            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                yield "ITMS Ticket Id, Previous Policy Number, Insurer Name, Policy type, Registration Number, Vehicle Category, Dealer Id, Bitly Status, Upload Status, Auto Generation Status, Bitly Type, Bitly Link, Bitly Upload Failure, Bitly AutoGeneration Failure\n";
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                yield "ITMS Ticket Id, Previous Policy Number, Insurer Name, Dealer Id, Bitly Status, Upload Status, Auto Generation Status, Bitly Type, Bitly Link, Bitly Upload Failure, Bitly AutoGeneration Failure\n";
            }
            for await (const record of records) {
                const hasBitlyUrl = record?.bitly_url && record?.bitly_url !== "";
                const bitlyStatus = hasBitlyUrl ? "Yes" : "No";

                const uploadedStatus = !record?.bitly_status?.uploaded?.status ? "Not Uploaded" : "Uploaded";

                const autogenStatus =
                    !record?.bitly_status?.auto_generated?.status ||
                    record?.bitly_status.auto_generated.status === Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED
                        ? "Not Generated"
                        : "Generated";

                const bitlyType =
                    record?.bitly_status?.auto_generated?.status === Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS
                        ? "Auto Generated"
                        : record?.bitly_status?.uploaded?.status === Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS
                        ? "Uploaded"
                        : "Not present";
                const failureUploadText = record?.bitly_status?.uploaded?.failure_reason || "";
                const failureAutogenText = record?.bitly_status?.auto_generated?.failure_reason || "";
                if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                    const line =
                        [
                            escapeCsv(record.itms_ticket_id),
                            escapeCsv(record.prev_policy_number),
                            escapeCsv(record.previous_insurer_name),
                            escapeCsv(record.renewal_policy_type || record.prev_policy_type),
                            escapeCsv(record.registration_number),
                            escapeCsv(record.vehicle_category),
                            escapeCsv(record.dealer_id),
                            escapeCsv(bitlyStatus),
                            escapeCsv(uploadedStatus),
                            escapeCsv(autogenStatus),
                            escapeCsv(bitlyType),
                            escapeCsv(record.bitly_url),
                            escapeCsv(failureUploadText),
                            escapeCsv(failureAutogenText),
                        ].join(",") + "\n";
                    yield `${record.itms_ticket_id || ""},${record.prev_policy_number || ""},${
                        record.previous_insurer_name || ""
                    },${record.renewal_policy_type || record.prev_policy_type || ""},${
                        record.registration_number || ""
                    },${record.vehicle_category || ""},${record.dealer_id || ""},${bitlyStatus || ""},${
                        uploadedStatus || ""
                    },${autogenStatus || ""},${bitlyType || ""},${record.bitly_url || "Not Found"},${
                        failureUploadText || ""
                    },${failureAutogenText || ""}\n`;
                } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                    const line =
                        [
                            escapeCsv(record.itms_ticket_id),
                            escapeCsv(record?.previous_policy_details?.policy_number),
                            escapeCsv(record.order.order_details[1].insurer_name),
                            escapeCsv(record.creationData.dealer_id),
                            escapeCsv(bitlyStatus),
                            escapeCsv(uploadedStatus),
                            escapeCsv(autogenStatus),
                            escapeCsv(bitlyType),
                            escapeCsv(record.bitly_url),
                            escapeCsv(failureUploadText),
                            escapeCsv(failureAutogenText),
                        ].join(",") + "\n";
                    yield line;
                }
            }

            processedCount += records.length;
        }
    }

    public async fetchTicketData(productType: string, ticketId: string) {
        try {
            const B2BSourceListarray = Object.entries(Constants.source)
                .filter(([key]) => key !== Constants.businessSource.B2C)
                .map(([, value]) => value);

            let ticketData: any[] = [];
            const response: Record<string, any> = {};
            const findCondition = { itms_ticket_id: Number(ticketId) };
            const sortObj = { _id: -1 };

            if (productType === "health") {
                const projectionObj = {
                    _id: 0,
                    "order.order_details.1.insurer_name": 1,
                    "creationData.source": 1,
                    "creationData.sub_source": 1,
                    bitly_url: 1,
                    bitly_status: 1,
                };
                ticketData = await this.healthLeadRepository.find(findCondition, projectionObj, sortObj);
                if (!ticketData.length) throw new Error("No data found");

                const record = ticketData[0];
                Object.assign(response, this.commonBitlyFields(record, Constants.PRODUCT_TYPE_MAPPING.health));

                const { source, sub_source } = record.creationData || {};
                response.source =
                    source === "B2C" && sub_source !== "FUSION"
                        ? "B2C"
                        : B2BSourceListarray.includes(source) && sub_source !== "FUSION"
                        ? "B2B"
                        : sub_source === "FUSION"
                        ? "FUSION"
                        : "N/A";

                response.insurer_name = record?.order?.order_details?.[1]?.insurer_name;
            } else if (productType === "motor") {
                const projectionObj = {
                    _id: 0,
                    bitly_url: 1,
                    bitly_status: 1,
                    previous_insurer_name: 1,
                    sub_source: 1,
                    eligibleForLMS: 1,
                };
                ticketData = await this.motorLeadRepository.find(findCondition, projectionObj, sortObj);
                if (!ticketData.length) {
                    return Promise.resolve({ status: 404, message: "Data Not Found" });
                }

                const record = ticketData[0];
                Object.assign(response, this.commonBitlyFields(record, Constants.PRODUCT_TYPE_MAPPING.motor));

                response.source =
                    record?.sub_source === "FUSION" ? "FUSION" : record?.eligibleForLMS === true ? "B2C" : "B2B";

                response.insurer_name = record?.previous_insurer_name;
            }

            return Promise.resolve({ status: 200, message: "Fetched Record Successfully", data: response });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BCRS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private commonBitlyFields(record: any, lob: string) {
        const hasBitlyUrl = record?.bitly_url && record?.bitly_url !== "";
        return {
            bitly_status: hasBitlyUrl ? "Yes" : "No",
            upload_status: record?.bitly_status?.uploaded?.status ? "Uploaded" : "Not Uploaded",
            auto_generation_status:
                record?.bitly_status?.auto_generated?.status === Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED ||
                !record?.bitly_status?.auto_generated?.status
                    ? "Not Generated"
                    : "Generated",
            bitly_type:
                record?.bitly_status?.auto_generated?.status === Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS
                    ? "Auto Generated"
                    : record?.bitly_status?.uploaded?.status === Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS
                    ? "Uploaded"
                    : "Not present",
            bitly_upload_failure: record?.bitly_status?.uploaded?.failure_reason || "",
            bitly_autogen_failure: record?.bitly_status?.auto_generated?.failure_reason || "",
            lob: lob,
            bitly_url: record?.bitly_url || "",
        };
    }
}
