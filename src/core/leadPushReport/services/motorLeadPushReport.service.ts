import { Injectable, Query } from "@nestjs/common";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { FetchItmsFailedLeadPushDataDto, FetchLeadPushCountDto } from "../dto/leadPushReport.dto";
import moment from "moment";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { Response } from "express";
import { createGzip } from "zlib";
import { pipeline as originalPipeline } from "stream";
import { promisify } from "util";
import FormData from "form-data";
import { LeadPushReportRepository } from "../repositories/leadPushReport.repository";
import { ReportService } from "src/core/itms/services/report.service";

const pipeline = promisify(originalPipeline);

@Injectable()
export class MotorLeadPushReportService {
    constructor(
        private readonly thirdPartyAPILogService: ThirdPartyApiLogService,
        private readonly thirdPatyUtility: ThirdPartyUtility,
        private readonly leadPushReportRepository: LeadPushReportRepository,
        private readonly motorLeadReporitory: MotorLeadRepository,
        private readonly reportService: ReportService,
    ) {}

    public async updateMotorLeadPushCounts() {
        try {
            const threeMonthDateRange = this.fillDateObjectForLeadPushReports();
            const combinedReportResults = [];

            for (const { startDate, endDate } of Object.values(threeMonthDateRange) as {
                startDate: string;
                endDate: string;
            }[]) {
                try {
                    const [itmsResult, renewalServiceResult, lmsResult] = await Promise.all([
                        this.fetchLeadPushCountFromItms(startDate, endDate),
                        this.fetchLeadPushCountFromRenewalService(startDate, endDate),
                        this.fetchLeadPushCountFromLMS(startDate, endDate),
                    ]);

                    combinedReportResults.push(itmsResult, renewalServiceResult, lmsResult);
                } catch (error) {
                    continue;
                }
            }
            await this.updateOrInsertCountObject(combinedReportResults);
            return Promise.resolve({ status: 200, message: "Data Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public fillDateObjectForLeadPushReports() {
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

    public async fetchLeadPushCountFromItms(startDate: string, endDate: string) {
        try {
            const currMonth = Constants.MONTH_MAPPING[moment(startDate).format("MM")];
            const currYear = moment(startDate).format("YYYY");
            // const leadPushCountParams: ThirdPartyGetDto = {
            //     thirdPartyApiLogService: this.thirdPartyAPILogService,
            //     apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.GET_MOTOR_LEAD_PUSH_REPORT_COUNTS.API_NAME,
            //     url: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL + Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.GET_MOTOR_LEAD_PUSH_REPORT_COUNTS.URL + `?startDate=${startDate}&endDate=${endDate}`,
            //     leadId: "",
            // }
            // const leadPushData: any = await this.thirdPatyUtility.get2(leadPushCountParams);
            const requestQuery = {
                startDate,
                endDate,
            };
            const leadPushData = await this.reportService.getLeadPushCount(
                requestQuery,
                Constants.PRODUCT_TYPE_MAPPING.motor,
            );
            if (leadPushData?.meta?.statusCode !== 200) {
                throw ResponseFormatter.getFormattedError("MLPRS002", MessageConstants.NO_DATA_FOUND);
            }
            return {
                currMonth,
                currYear,
                countDataSource: Constants.LEAD_PUSH_REPORT.REQUEST_DATA_SOURCE.ITMS,
                ...leadPushData?.data,
            };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async updateOrInsertCountObject(queryCountResults) {
        try {
            const zeroInsurerQueryArray = [];
            const newCountDocsArray = [];
            const insertedArray = [];
            for (const result of queryCountResults) {
                const { currYear, currMonth: tempMonth, countDataSource, ...leadCounts } = result;
                const currMonth = tempMonth.toLowerCase();
                const zeroInsurerQuery = {
                    year: currYear,
                    month: currMonth,
                    product_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                    insurer_id: { $ne: 0 },
                };
                zeroInsurerQueryArray.push(zeroInsurerQuery);

                for (const [key, sourceName] of Object.entries(Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING)) {
                    const leads = leadCounts[key];

                    if (!leads || !Array.isArray(leads) || leads.length === 0) {
                        continue;
                    }
                    for (const lead of leads) {
                        const {
                            policy_type: policyType,
                            vehicle_type: vehicleType,
                            insurer_id: tempInsurerId,
                            count: tempCount,
                            lms_status: status,
                        } = lead;

                        const count = Number(tempCount) || 0;
                        const insurerId = Number(tempInsurerId) || 0;

                        if (insurerId === 0) continue;

                        const policyTypeMapped =
                            Constants.LEAD_PUSH_REPORT.POLICY_TYPE_MAPPING[policyType.charAt(0).toLowerCase()];
                        const vehicleTypeMapped = Constants.LEAD_PUSH_REPORT.VEHICLE_TYPE_MAPPING[vehicleType];
                        let statusMapped;
                        if (status === Constants.LEAD_PUSH_STATUS.IN_PROGRESS) {
                            statusMapped = status.split(" ")[1].toLowerCase();
                        } else {
                            statusMapped = status.toLowerCase();
                        }
                        const countDataSourceMapped = countDataSource.toLowerCase();
                        const keyToBeStored = `${policyTypeMapped}_${vehicleTypeMapped}_${countDataSourceMapped}_${statusMapped}`;
                        const existingDoc = newCountDocsArray.find(
                            (doc) =>
                                doc.year === currYear &&
                                doc.month === currMonth &&
                                doc.insurer_id === insurerId &&
                                doc.source === sourceName &&
                                doc.product_type === Constants.PRODUCT_TYPE_MAPPING.motor,
                        );

                        if (existingDoc) {
                            if (existingDoc[keyToBeStored]) {
                                existingDoc[keyToBeStored] += count;
                            } else {
                                existingDoc[keyToBeStored] = count;
                            }
                        } else {
                            newCountDocsArray.push({
                                year: currYear,
                                month: currMonth,
                                insurer_id: insurerId,
                                source: sourceName,
                                product_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                                [keyToBeStored]: count,
                            });
                        }
                    }
                }
            }
            for (const newDoc of newCountDocsArray) {
                const objectFindCondition = {
                    year: newDoc.year,
                    month: newDoc.month,
                    insurer_id: newDoc.insurer_id,
                    source: newDoc.source,
                    product_type: newDoc.product_type,
                };

                const existingDocs: any = await this.leadPushReportRepository.findWithOptions(objectFindCondition, {});

                if (existingDocs.length) {
                    const existingDoc = existingDocs[0];
                    const keysToReset = Object.keys(existingDoc).filter(
                        (key) =>
                            ![
                                "year",
                                "month",
                                "insurer_id",
                                "source",
                                "product_type",
                                "_id",
                                "createdAt",
                                "updatedAt",
                                "__v",
                            ].includes(key),
                    );
                    const resetKeys = keysToReset.forEach((key) => {
                        if (!newDoc[key]) {
                            newDoc[key] = 0;
                        }
                    });
                    Object.assign(newDoc, resetKeys);
                    await this.leadPushReportRepository.update(existingDoc._id, newDoc);
                } else {
                    insertedArray.push(newDoc);
                }
            }
            if (insertedArray.length > 0) {
                await this.leadPushReportRepository.createMany(insertedArray);
            }
            const zeroInsurerQueryUniqueArray = zeroInsurerQueryArray.filter(
                (obj, index, self) => index === self.findIndex((o) => JSON.stringify(o) === JSON.stringify(obj)),
            );
            await this.updateInsertAllInsurerDocument(zeroInsurerQueryUniqueArray);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async updateInsertAllInsurerDocument(zeroInsurerQueryArray: any[]) {
        try {
            const zeroInsurerQueryupdatedArray = zeroInsurerQueryArray.flatMap((item) => {
                return Object.values(Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING).map((source) => ({
                    year: item.year,
                    month: item.month,
                    product_type: item.product_type,
                    insurer_id: item.insurer_id,
                    source: source,
                }));
            });

            const allAggregatedData = [];

            for (const item of zeroInsurerQueryupdatedArray) {
                const existingDocs = await this.leadPushReportRepository.findWithOptions(
                    {
                        year: item.year,
                        month: item.month,
                        product_type: item.product_type,
                        insurer_id: item.insurer_id,
                        source: item.source,
                    },
                    {},
                );

                if (existingDocs && existingDocs.length > 0) {
                    const aggregatedValues: any = {};

                    for (const existingDoc of existingDocs) {
                        Object.keys(existingDoc).forEach((key) => {
                            if (
                                [
                                    "_id",
                                    "year",
                                    "month",
                                    "product_type",
                                    "source",
                                    "insurer_id",
                                    "createdAt",
                                    "updatedAt",
                                ].includes(key)
                            ) {
                                return;
                            }

                            if (existingDoc[key]) {
                                aggregatedValues[key] = (aggregatedValues[key] || 0) + existingDoc[key];
                            }
                        });
                    }

                    allAggregatedData.push({
                        year: item.year,
                        month: item.month,
                        product_type: item.product_type,
                        source: item.source,
                        ...aggregatedValues,
                    });
                }
            }

            const newDocuments = [];

            for (const item of zeroInsurerQueryupdatedArray) {
                const query = {
                    year: item.year,
                    month: item.month,
                    product_type: item.product_type,
                    insurer_id: 0,
                    source: item.source,
                };

                const existingZeroInsurerDoc: any = await this.leadPushReportRepository.findWithOptions(query, {});
                const matchingAggregatedData = allAggregatedData.find(
                    (data) =>
                        data.year === item.year &&
                        data.month === item.month &&
                        data.product_type === item.product_type &&
                        data.source === item.source,
                );

                if (existingZeroInsurerDoc.length) {
                    const keysToRetain = [
                        "_id",
                        "year",
                        "month",
                        "source",
                        "product_type",
                        "insurer_id",
                        "__v",
                        "createdAt",
                        "updatedAt",
                    ];

                    const unsetFields = Object.keys(existingZeroInsurerDoc[0]).reduce((acc, key) => {
                        if (
                            !keysToRetain.includes(key) &&
                            !Object.prototype.hasOwnProperty.call(matchingAggregatedData, key)
                        ) {
                            acc[key] = "";
                        }
                        return acc;
                    }, {});

                    await this.leadPushReportRepository.updateOne(query, {
                        ...(Object.keys(unsetFields).length > 0 && { $unset: unsetFields }),
                        $set: matchingAggregatedData,
                    });
                } else {
                    if (matchingAggregatedData && Object.keys(matchingAggregatedData).length > 4) {
                        newDocuments.push({ ...query, ...matchingAggregatedData });
                    }
                }
            }

            if (newDocuments.length > 0) {
                await this.leadPushReportRepository.createMany(newDocuments);
            }
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async getMotorLeadPushCounts(productType: string, query: FetchLeadPushCountDto) {
        try {
            const { year, month, source, insurerId } = query;
            const reportResult = [
                {
                    cp_4w_itms_total: 0,
                    cp_4w_itms_success: 0,
                    cp_4w_itms_failed: 0,
                    cp_4w_itms_progress: 0,
                    cp_4w_rs_total: 0,
                    cp_4w_rs_success: 0,
                    cp_4w_rs_failed: 0,
                    cp_4w_rs_progress: 0,
                    cp_4w_lms_success: 0,
                },
                {
                    od_4w_itms_total: 0,
                    od_4w_itms_success: 0,
                    od_4w_itms_failed: 0,
                    od_4w_itms_progress: 0,
                    od_4w_rs_total: 0,
                    od_4w_rs_success: 0,
                    od_4w_rs_failed: 0,
                    od_4w_rs_progress: 0,
                    od_4w_lms_success: 0,
                },
                {
                    tp_4w_itms_total: 0,
                    tp_4w_itms_success: 0,
                    tp_4w_itms_failed: 0,
                    tp_4w_itms_progress: 0,
                    tp_4w_rs_total: 0,
                    tp_4w_rs_success: 0,
                    tp_4w_rs_failed: 0,
                    tp_4w_rs_progress: 0,
                    tp_4w_lms_success: 0,
                },
                {
                    cp_2w_itms_total: 0,
                    cp_2w_itms_success: 0,
                    cp_2w_itms_failed: 0,
                    cp_2w_itms_progress: 0,
                    cp_2w_rs_total: 0,
                    cp_2w_rs_success: 0,
                    cp_2w_rs_failed: 0,
                    cp_2w_rs_progress: 0,
                    cp_2w_lms_success: 0,
                },
                {
                    od_2w_itms_total: 0,
                    od_2w_itms_success: 0,
                    od_2w_itms_failed: 0,
                    od_2w_itms_progress: 0,
                    od_2w_rs_total: 0,
                    od_2w_rs_success: 0,
                    od_2w_rs_failed: 0,
                    od_2w_rs_progress: 0,
                    od_2w_lms_success: 0,
                },
                {
                    tp_2w_itms_total: 0,
                    tp_2w_itms_success: 0,
                    tp_2w_itms_failed: 0,
                    cp_2w_itms_progress: 0,
                    tp_2w_rs_total: 0,
                    tp_2w_rs_success: 0,
                    tp_2w_rs_failed: 0,
                    tp_2w_rs_progress: 0,
                    tp_2w_lms_success: 0,
                },
                {
                    cv_itms_total: 0,
                    cv_itms_success: 0,
                    cv_itms_failed: 0,
                    cv_itms_progress: 0,
                    cv_rs_total: 0,
                    cv_rs_success: 0,
                    cv_rs_failed: 0,
                    cv_rs_progress: 0,
                    cv_lms_success: 0,
                },
            ];

            const reportQueryFindCondition = {
                year: year,
                month: month.toLowerCase(),
                product_type: productType,
                source: source.toUpperCase(),
                insurer_id: insurerId,
            };
            const reportQueryResult = await this.leadPushReportRepository.findOne(reportQueryFindCondition);

            for (const reportEntry of reportResult) {
                for (const key in reportEntry) {
                    if (reportQueryResult && reportQueryResult[key]) {
                        reportEntry[key] += reportQueryResult[key];
                    }
                }
            }

            reportResult[6].cv_itms_success = this.calculateCvCount(
                Constants.LEAD_PUSH_REPORT.cvItmsSuccessKeys,
                reportQueryResult,
            );
            reportResult[6].cv_itms_failed = this.calculateCvCount(
                Constants.LEAD_PUSH_REPORT.cvItmsFailedKeys,
                reportQueryResult,
            );
            reportResult[6].cv_itms_progress = this.calculateCvCount(
                Constants.LEAD_PUSH_REPORT.cvItmsProgressKeys,
                reportQueryResult,
            );
            reportResult[6].cv_itms_total =
                reportResult[6].cv_itms_failed + reportResult[6].cv_itms_success + reportResult[6].cv_itms_progress;
            reportResult[6].cv_rs_success = this.calculateCvCount(
                Constants.LEAD_PUSH_REPORT.cvRsSuccessKeys,
                reportQueryResult,
            );
            reportResult[6].cv_rs_failed = this.calculateCvCount(
                Constants.LEAD_PUSH_REPORT.cvRsFailedKeys,
                reportQueryResult,
            );
            reportResult[6].cv_rs_progress = this.calculateCvCount(
                Constants.LEAD_PUSH_REPORT.cvRsProgressKeys,
                reportQueryResult,
            );
            reportResult[6].cv_rs_total =
                reportResult[6].cv_rs_failed + reportResult[6].cv_rs_success + reportResult[6].cv_rs_progress;
            reportResult[6].cv_lms_success = this.calculateCvCount(
                Constants.LEAD_PUSH_REPORT.cvLmsSuccessKeys,
                reportQueryResult,
            );

            for (const reportEntry of reportResult) {
                for (const key in reportEntry) {
                    if (key.includes("_total")) {
                        const successKey = key.replace("_total", "_success");
                        const failedKey = key.replace("_total", "_failed");
                        const progressKey = key.replace("_total", "_progress");

                        reportEntry[key] =
                            (reportEntry[successKey] || 0) +
                            (reportEntry[failedKey] || 0) +
                            (reportEntry[progressKey] || 0);
                    }
                }
            }

            const transformReportResult = this.transformResponse(reportResult);

            return Promise.resolve({ status: 200, message: "Success", data: transformReportResult });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private calculateCvCount(keys: string[], reportQueryResult: any): number {
        return keys.reduce((sum, key) => sum + ((reportQueryResult && reportQueryResult[key]) || 0), 0);
    }

    private transformResponse(reportResult: any[]): any {
        const keys = ["cp_4w", "od_4w", "tp_4w", "cp_2w", "od_2w", "tp_2w", "cv"];

        const transformedData: any = {};
        const totalRow: any = {};

        reportResult.forEach((entry, index) => {
            transformedData[keys[index]] = {};

            for (const key in entry) {
                const splitKey = key.split(/_(.+)/);
                const [, subKey] = splitKey;
                const normalizedSubKey = subKey?.replace(/^(4w_|2w_)/, "") || subKey;
                transformedData[keys[index]][normalizedSubKey] = entry[key];

                totalRow[normalizedSubKey] = (totalRow[normalizedSubKey] || 0) + entry[key];
            }
        });

        transformedData["total"] = totalRow;

        return transformedData;
    }

    public async fetchLeadPushCountFromRenewalService(startDate: string, endDate: string) {
        try {
            const currMonth = Constants.MONTH_MAPPING[moment(startDate).format("MM")];
            const currYear = moment(startDate).format("YYYY");
            const leadPushData = await this.getRsLeadPushCounts(startDate, endDate);

            return {
                currMonth,
                currYear,
                countDataSource: Constants.LEAD_PUSH_REPORT.REQUEST_DATA_SOURCE.RENEWAL_SERVICE,
                ...leadPushData,
            };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async getRsLeadPushCounts(startDate: string, endDate: string) {
        try {
            const [fusionLeadCount, b2cLeadCount, b2bLeadCount] = await Promise.all([
                await this.getRsLeadPushResultBySource(Constants.businessSource.FUSION, startDate, endDate),
                await this.getRsLeadPushResultBySource(Constants.businessSource.B2C, startDate, endDate),
                await this.getRsLeadPushResultBySource(Constants.businessSource.B2B, startDate, endDate),
            ]);

            return { fusionLeadCount, b2cLeadCount, b2bLeadCount };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async getRsLeadPushResultBySource(source: string, startDate: string, endDate: string) {
        try {
            const matchObj: any = {
                pyp_end_date: {
                    $gte: startDate,
                    $lte: endDate,
                },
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
                    renewal_policy_type: "$renewal_policy_type",
                    vehicle_category: "$vehicle_category",
                    previous_insurer_id: "$previous_insurer_id",
                    status: "$status",
                },
                prev_policy_type: { $first: "$prev_policy_type" },
                count: { $sum: 1 },
            };

            const projectionObj = {
                _id: 0,
                policy_type: { $ifNull: ["$_id.renewal_policy_type", "$prev_policy_type"] },
                vehicle_type: "$_id.vehicle_category",
                insurer_id: "$_id.previous_insurer_id",
                lms_status: "$_id.status",
                count: "$count",
            };

            const resp = await this.motorLeadReporitory.countDocsAggregate(matchObj, groupObj, projectionObj);
            for (const entry of resp) {
                const vehicleTypeText = entry.vehicle_type;
                delete entry.vehicle_type;
                entry.vehicle_type = Constants.vehicleCategoryMapping[vehicleTypeText.toLowerCase()];
            }
            return resp;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async fetchLeadPushCountFromLMS(startDate: string, endDate: string) {
        try {
            const currMonth = Constants.MONTH_MAPPING[moment(startDate).format("MM")];
            const currYear = moment(startDate).format("YYYY");
            const formData = new FormData();
            formData.append("start_date", startDate);
            formData.append("end_date", endDate);
            const leadPushCountParams: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.FETCH_DIALER_PUSH_COUNT.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.FETCH_DIALER_PUSH_COUNT.URL,
                body: formData,
                leadId: "",
                headers: {
                    ...formData.getHeaders(),
                    "Content-Type": "application/x-www-form-urlencoded",
                },
            };
            const leadPushData: any = await this.thirdPatyUtility.post2(leadPushCountParams);
            if (leadPushData.length === 0) {
                return Promise.reject(ResponseFormatter.getFormattedError("MLPRS010", MessageConstants.NO_DATA_FOUND));
            }
            return {
                currMonth,
                currYear,
                countDataSource: Constants.LEAD_PUSH_REPORT.REQUEST_DATA_SOURCE.LMS,
                b2cLeadCount: leadPushData,
            };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPRS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async getMotorLeadPushDownloadData(query: FetchLeadPushCountDto, res: Response) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { month, year, source: initialSource, insurerId } = query;
            const source = initialSource.toUpperCase();

            const startDate = moment(`${month} ${year}`, "MMMM YYYY").startOf("month").format("YYYY-MM-DD");
            const endDate = moment(`${month} ${year}`, "MMMM YYYY").endOf("month").format("YYYY-MM-DD");
            const downloadDataFindCondition = {
                ...(insurerId && { previous_insurer_id: insurerId }),
                ...(source === Constants.businessSource.B2C
                    ? { eligibleForLMS: true, sub_source: { $ne: Constants.businessSource.FUSION } }
                    : source === Constants.businessSource.B2B
                    ? { eligibleForLMS: false, sub_source: { $ne: Constants.businessSource.FUSION } }
                    : { sub_source: Constants.businessSource.FUSION }),
                pyp_end_date: {
                    $gte: startDate,
                    $lte: endDate,
                },
            };
            const projectionObj = {
                _id: 0,
                status: 1,
                itms_ticket_id: 1,
                pyp_end_date: 1,
                source: 1,
                sub_source: 1,
                registration_number: 1,
                vehicle_category: 1,
                prev_policy_type: 1,
                dealer_id: 1,
                prev_policy_number: 1,
                stageError: 1,
                policy_start_date: 1,
                policy_end_date: 1,
                od_policy_start_date: 1,
                od_policy_end_date: 1,
                tp_policy_start_date: 1,
                tp_policy_end_date: 1,
                policy_medium: 1,
                case_type: 1,
                previous_insurer_name: 1,
            };
            const batchSize = Constants.DOWNLOAD_BATCH_SIZE;
            const gzip = createGzip();
            const csvStream = this.generateCsvStream(downloadDataFindCondition, projectionObj, batchSize);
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
                ResponseFormatter.getFormattedError("MLPRS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async *generateCsvStream(query: any, projection: any, batchSize: number) {
        let processedCount = 0;
        const totalCount = await this.motorLeadReporitory.countDocuments(query);
        // Add CSV header
        yield "ITMS Ticket Id, Insurer Name, Expiry Date, Source, Sub Source, Registration Number, Vehicle Category, Policy Type, Dealer Id, Policy Medium, Previous Policy Number, Case Type, Policy Start Date, Policy End Date, OD Policy Start Date, OD Policy End Date, TP Policy Start Date, TP Policy End Date, Renewal Service Status, Failure Reason\n";

        while (processedCount < totalCount) {
            const records = await this.motorLeadReporitory.findWithOptions(
                query,
                projection,
                processedCount,
                batchSize,
            );
            if (!records || records.length === 0) {
                console.warn("No records found for query", query);
            } else {
                for (const record of records) {
                    yield `${record.itms_ticket_id || ""},${record.previous_insurer_name || ""},${
                        record.pyp_end_date || ""
                    },${record.source || ""},${record.sub_source || ""},${record.registration_number || ""},${
                        record.vehicle_category || ""
                    },${record.prev_policy_type || ""},${record.dealer_id || ""},${record.policy_medium || ""},${
                        record.prev_policy_number || ""
                    },${record.case_type || ""},${record.policy_start_date || ""},${record.policy_end_date || ""},${
                        record.od_policy_start_date || ""
                    },${record.od_policy_end_date || ""},${record.tp_policy_start_date || ""},${
                        record.tp_policy_end_date || ""
                    },${record.status || ""},"${(record.stageError || "")
                        .replace(/"/g, '""')
                        .replace(/\n/g, " ")
                        .replace(/\r/g, "")}"\n`;
                }
                processedCount += records.length;
            }
        }
    }

    public async getMotorItmsFailedLeadData(@Query() query: FetchItmsFailedLeadPushDataDto, res: Response) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { month, year } = query;
            const startDate = moment(`${month} ${year}`, "MMMM YYYY").startOf("month").format("YYYY-MM-DD");
            const endDate = moment(`${month} ${year}`, "MMMM YYYY").endOf("month").format("YYYY-MM-DD");
            const itmsFailedLeadDataParams: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName:
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.GET_MOTOR_LEAD_PUSH_REPORT_COUNTS.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.GET_MOTOR_ITMS_FAILED_LEAD_DATA.URL +
                    `?startDate=${startDate}&endDate=${endDate}`,
                leadId: "-2",
            };
            const leadPushData: any = await this.thirdPatyUtility.get2(itmsFailedLeadDataParams);
            if (leadPushData?.meta?.statusCode !== 200 || !leadPushData?.data?.length) {
                throw ResponseFormatter.getFormattedError("MLPRS013", MessageConstants.NO_DATA_FOUND);
            }

            const gzip = createGzip();
            const csvStream = this.generateItmsFailedCsvStream(leadPushData.data);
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
                ResponseFormatter.getFormattedError("MLPRS014", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async *generateItmsFailedCsvStream(records: Array<any>) {
        yield "ITMS Ticket Id,Registration Number, Policy Start Date, Policy End Date, OD Policy Start Date, OD Policy End Date, TP Policy Start Date, TP Policy End Date, Source, Sub Source, Vehicle Type, Vehicle Sub Type, Policy Type, Case Type, Customer Name, Policy Medium, Dealer Id, Make Model Name, Prev Policy Number\n";
        for (const record of records) {
            yield `${record.policyId || ""},${record.registrationNo || ""},${record.policyStartDate || ""},${
                record.policyEndDate || ""
            },${record.odPolicyStartDate || ""},${record.odPolicyEndDate || ""},${record.tpPolicyStartDate || ""},${
                record.tpPolicyEndDate || ""
            },${record.policySource || ""},${record.policySubSource || ""},${record.vehicleType || ""},${
                record.vehicleSubType || ""
            },${record.policyType || ""},${record.caseType || ""},${record.cusFirstName + record.cusLastName || ""},${
                record.policyMedium || ""
            },${record.dealerId || ""},${record.makeModelName || ""},${record.policyNumber || ""}"\n`;
        }
    }
}
