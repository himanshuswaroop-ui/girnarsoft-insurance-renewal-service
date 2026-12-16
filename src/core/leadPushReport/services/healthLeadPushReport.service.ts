import { Injectable, Query } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import moment from "moment";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyGetDto } from "src/lib/dto/thirdParty.dto";
import { FetchItmsFailedLeadPushDataDto, FetchLeadPushCountDto } from "../dto/leadPushReport.dto";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { Response } from "express";
import { createGzip } from "zlib";
import { pipeline as originalPipeline } from "stream";
import { promisify } from "util";
import { IHealthProcessLeadPushReportCount } from "../interfaces/leadPushReport.interface";
import { LeadPushReportRepository } from "../repositories/leadPushReport.repository";
import { ReportService } from "src/core/itms/services/report.service";

const pipeline = promisify(originalPipeline);

@Injectable()
export class HealthLeadPushReportService {
    constructor(
        private readonly thirdPartyAPILogService: ThirdPartyApiLogService,
        private readonly thirdPatyUtility: ThirdPartyUtility,
        private readonly leadPushReportRepository: LeadPushReportRepository,
        private readonly healthLeadReporitory: HealthLeadRepository,
        private readonly reportService: ReportService,
    ) {}

    public async updateHealthLeadPushCounts() {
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
                        this.fetchLeadPushCountFromLms(startDate, endDate),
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
                ResponseFormatter.getFormattedError("HLPRS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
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
            //     apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.GET_HEALTH_LEAD_PUSH_REPORT_COUNTS.API_NAME,
            //     url: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL + Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.GET_HEALTH_LEAD_PUSH_REPORT_COUNTS.URL + `?startDate=${startDate}&endDate=${endDate}`,
            //     leadId: "",
            // }
            // const leadPushData: any = await this.thirdPatyUtility.get2(leadPushCountParams);
            const requestQuery = {
                startDate,
                endDate,
            };
            const leadPushData = await this.reportService.getLeadPushCount(
                requestQuery,
                Constants.PRODUCT_TYPE_MAPPING.health,
            );
            if (leadPushData?.meta?.statusCode !== 200) {
                throw ResponseFormatter.getFormattedError("HLPRS002", MessageConstants.NO_DATA_FOUND);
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
                ResponseFormatter.getFormattedError("HLPRS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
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
                    product_type: Constants.PRODUCT_TYPE_MAPPING.health,
                    insurer_id: { $ne: 0 },
                };
                zeroInsurerQueryArray.push(zeroInsurerQuery);

                for (const [key, sourceName] of Object.entries(Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING)) {
                    const leads = leadCounts[key];

                    if (!leads || !Array.isArray(leads) || leads.length === 0) {
                        continue;
                    }

                    for (const lead of leads) {
                        const leadData = {
                            year: currYear,
                            month: currMonth,
                            insurer_id: lead.insurer_id,
                            source: sourceName,
                            product_type: Constants.PRODUCT_TYPE_MAPPING.health,
                        };

                        let countDataObject;
                        const countDataSourceMapped = countDataSource.toLowerCase();

                        if (countDataSource === Constants.LEAD_PUSH_REPORT.REQUEST_DATA_SOURCE.ITMS) {
                            const totalKeyToBeStored = `${Constants.PRODUCT_TYPE_MAPPING.health}_${countDataSourceMapped}_total`;
                            const successKeyToBeStored = `${Constants.PRODUCT_TYPE_MAPPING.health}_${countDataSourceMapped}_success`;
                            const failedKeyToBeStored = `${Constants.PRODUCT_TYPE_MAPPING.health}_${countDataSourceMapped}_failed`;
                            const progressKeyToBeStored = `${Constants.PRODUCT_TYPE_MAPPING.health}_${countDataSourceMapped}_progress`;

                            countDataObject = {
                                ...leadData,
                                [totalKeyToBeStored]: parseInt(lead.eligibleLeadCount, 0),
                                [successKeyToBeStored]: parseInt(lead.successLeadCount, 0),
                                [failedKeyToBeStored]: parseInt(lead.failedLeadCount, 0),
                                [progressKeyToBeStored]: parseInt(lead.progressLeadCount, 0),
                            };
                        }

                        if (countDataSource === Constants.LEAD_PUSH_REPORT.REQUEST_DATA_SOURCE.RENEWAL_SERVICE) {
                            const status = lead.status;
                            let statusMapped = status.toLowerCase();
                            if (status === Constants.LEAD_PUSH_STATUS.IN_PROGRESS) {
                                statusMapped = statusMapped.split(" ")[1];
                            }
                            const keyToBeStored = `${Constants.PRODUCT_TYPE_MAPPING.health}_${countDataSourceMapped}_${statusMapped}`;

                            countDataObject = {
                                ...leadData,
                                [keyToBeStored]: lead.count,
                            };
                        }

                        if (countDataSource === Constants.LEAD_PUSH_REPORT.REQUEST_DATA_SOURCE.LMS) {
                            const totalDialerLeadsPushed = `${Constants.PRODUCT_TYPE_MAPPING.health}_${countDataSourceMapped}_success`;
                            countDataObject = {
                                ...leadData,
                                [totalDialerLeadsPushed]: lead.total_leads,
                            };
                        }
                        const existingDoc = newCountDocsArray.find(
                            (doc) =>
                                doc.year === currYear &&
                                doc.month === currMonth &&
                                doc.insurer_id === lead.insurer_id &&
                                doc.source === sourceName &&
                                doc.product_type === Constants.PRODUCT_TYPE_MAPPING.health,
                        );

                        if (existingDoc) {
                            Object.keys(countDataObject).forEach((key) => {
                                // Skip identifier fields - only update numeric count fields
                                if (!["year", "month", "insurer_id", "source", "product_type"].includes(key)) {
                                    existingDoc[key] = (existingDoc[key] || 0) + countDataObject[key];
                                }
                            });
                        } else {
                            newCountDocsArray.push(countDataObject);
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
                    product_type: Constants.PRODUCT_TYPE_MAPPING.health,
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

                    keysToReset.forEach((key) => {
                        if (!(key in newDoc)) {
                            newDoc[key] = 0;
                        }
                    });

                    await this.leadPushReportRepository.update(existingDoc._id, newDoc);
                } else {
                    insertedArray.push(newDoc);
                }
            }

            if (insertedArray.length > 0) {
                await this.leadPushReportRepository.createMany(insertedArray);
            }

            const zeroInsurerQueryUniqueArray = zeroInsurerQueryArray.filter(
                (obj, index, self) => index === self.findIndex((doc) => JSON.stringify(doc) === JSON.stringify(obj)),
            );
            await this.updateInsertAllInsurerDocument(zeroInsurerQueryUniqueArray);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLPRS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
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
                const existingDocs: any = await this.leadPushReportRepository.findWithOptions(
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

                const existingZeroInsurerDoc = await this.leadPushReportRepository.findWithOptions(query, {});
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
                ResponseFormatter.getFormattedError("HLPRS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async getHealthLeadPushCounts(productType: string, query: FetchLeadPushCountDto) {
        try {
            const { year, month, source, insurerId } = query;
            const reportResult = {
                retail: {
                    itms_total: 0,
                    itms_success: 0,
                    itms_failed: 0,
                    itms_progress: 0,
                    rs_total: 0,
                    rs_success: 0,
                    rs_progress: 0,
                    rs_failed: 0,
                    lms_success: 0,
                },
            };

            const reportQueryFindCondition = {
                year: year,
                month: month.toLowerCase(),
                product_type: productType,
                source: source.toUpperCase(),
                insurer_id: insurerId,
            };

            const reportQueryResult = await this.leadPushReportRepository.findOne(reportQueryFindCondition);

            if (reportQueryResult) {
                reportResult.retail.itms_success += reportQueryResult.health_itms_success || 0;
                reportResult.retail.itms_failed += reportQueryResult.health_itms_failed || 0;
                reportResult.retail.itms_total += reportQueryResult.health_itms_total || 0;
                reportResult.retail.itms_progress += reportQueryResult.health_itms_progress || 0;
                reportResult.retail.rs_success += reportQueryResult.health_rs_success || 0;
                reportResult.retail.rs_progress += reportQueryResult.health_rs_progress || 0;
                reportResult.retail.rs_failed += reportQueryResult.health_rs_failed || 0;
                reportResult.retail.rs_total +=
                    reportResult.retail.rs_success + reportResult.retail.rs_failed + reportResult.retail.rs_progress ||
                    0;
                reportResult.retail.lms_success += reportQueryResult.health_lms_success || 0;
            }

            return Promise.resolve({ status: 200, message: "Success", data: reportResult });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLPRS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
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
                ResponseFormatter.getFormattedError("HLPRS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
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
                ResponseFormatter.getFormattedError("HLPRS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async getRsLeadPushResultBySource(source: string, startDate: string, endDate: string) {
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
                    status: "$status",
                },
                count: { $sum: 1 },
            };

            const projectionObj = {
                _id: 0,
                insurer_id: "$_id.previous_insurer_id",
                status: "$_id.status",
                count: "$count",
            };

            const resp = await this.healthLeadReporitory.countDocsAggregate(matchObj, groupObj, projectionObj);
            return resp;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLPRS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async fetchLeadPushCountFromLms(startDate: string, endDate: string) {
        try {
            const currMonth = Constants.MONTH_MAPPING[moment(startDate).format("MM")];
            const currYear = moment(startDate).format("YYYY");
            const lmsLeadPushCountParams: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMS_API.SERVICE.FETCH_DIALER_PUSH_COUNT.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMS_API.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMS_API.SERVICE.FETCH_DIALER_PUSH_COUNT.URL +
                    `?digest=${Constants.HEALTH_CRM_CONFIGS.LMS_DIGEST_KEY}&start_date=${startDate}&end_date=${endDate}`,
                leadId: "",
            };
            const lmsLeadPushData: any = await this.thirdPatyUtility.get2(lmsLeadPushCountParams);
            if (lmsLeadPushData?.statusCode != "200") {
                throw ResponseFormatter.getFormattedError("HLPRS011", MessageConstants.NO_DATA_FOUND);
            }
            return {
                currMonth,
                currYear,
                countDataSource: Constants.LEAD_PUSH_REPORT.REQUEST_DATA_SOURCE.LMS,
                b2cLeadCount: lmsLeadPushData?.result,
            };
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLPRS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    public async getHealthLeadPushDownloadData(query: FetchLeadPushCountDto, res: Response) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { month, year, source: tempSource, insurerId } = query;
            const source = tempSource.toUpperCase();

            const startDate = moment(`${month} ${year}`, "MMMM YYYY").startOf("month").format("YYYY-MM-DD");
            const endDate = moment(`${month} ${year}`, "MMMM YYYY").endOf("month").format("YYYY-MM-DD");
            const downloadDataFindCondition: any = {
                ...(insurerId && { "order.order_details.1.insured_id": insurerId }),
                "previous_policy_details.policy_end_date": {
                    $gte: startDate,
                    $lte: endDate,
                },
            };

            if (source === Constants.businessSource.B2C) {
                downloadDataFindCondition["creationData.sub_source"] = { $ne: "FUSION" };
                downloadDataFindCondition["$and"] = [{ lms_lead_id: { $exists: true } }, { lms_lead_id: { $ne: 0 } }];
            } else if (source === Constants.businessSource.FUSION) {
                downloadDataFindCondition["creationData.sub_source"] = "FUSION";
            } else if (source === Constants.businessSource.B2B) {
                downloadDataFindCondition["creationData.sub_source"] = { $ne: "FUSION" };
                downloadDataFindCondition["$or"] = [{ lms_lead_id: { $exists: false } }, { lms_lead_id: 0 }];
            }
            const projectionObj = {
                _id: 0,
                status: 1,
                itms_ticket_id: 1,
                stageError: 1,
                "previous_policy_details.policy_start_date": 1,
                "previous_policy_details.policy_end_date": 1,
                "previous_policy_details.policy_number": 1,
                "creationData.source": 1,
                "creationData.sub_source": 1,
                "creationData.dealer_id": 1,
                "creationData.medium": 1,
                "order.order_details.1.insurer_name": 1,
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
                ResponseFormatter.getFormattedError("HLPRS013", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async *generateCsvStream(query: any, projection: any, batchSize: number) {
        let processedCount = 0;
        const totalCount = await this.healthLeadReporitory.countDocuments(query);
        // Add CSV header
        yield "ITMS Ticket Id, Insurer Name, Policy Start Date, Policy Expiry Date, Source, Sub Source, Policy Number, Dealer Id, Policy Medium, Renewal Service Status, Failure reason\n";

        while (processedCount < totalCount) {
            const records = await this.healthLeadReporitory.findWithOptions(
                query,
                projection,
                processedCount,
                batchSize,
            );
            if (!records || records.length === 0) {
                console.warn("No records found for query", query);
            } else {
                for (const record of records) {
                    yield `${record.itms_ticket_id || ""},${record.order.order_details[1].insurer_name || ""},${
                        record.previous_policy_details.policy_start_date || ""
                    },${record.previous_policy_details.policy_end_date || ""},${record.creationData.source || ""},${
                        record.creationData.sub_source || ""
                    },"${record?.previous_policy_details?.policy_number || ""}",${
                        record.creationData.dealer_id || ""
                    },${record.creationData.medium || ""},${record.status || ""},"${(record.stageError || "")
                        .replace(/"/g, '""')
                        .replace(/\n/g, " ")
                        .replace(/\r/g, "")}"\n`;
                }
                processedCount += records.length;
            }
        }
    }

    public async getHealthItmsFailedLeadData(@Query() query: FetchItmsFailedLeadPushDataDto, res: Response) {
        try {
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Content-Disposition", `attachment; filename="data_${new Date().toISOString()}.csv.gz"`);
            const { month, year } = query;
            const startDate = moment(`${month} ${year}`, "MMMM YYYY").startOf("month").format("YYYY-MM-DD");
            const endDate = moment(`${month} ${year}`, "MMMM YYYY").endOf("month").format("YYYY-MM-DD");
            const itmsFailedLeadDataParams: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName:
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.GET_HEALTH_ITMS_FAILED_LEAD_DATA.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.GET_HEALTH_ITMS_FAILED_LEAD_DATA.URL +
                    `?startDate=${startDate}&endDate=${endDate}`,
                leadId: "-2",
            };
            const leadPushData: any = await this.thirdPatyUtility.get2(itmsFailedLeadDataParams);
            if (leadPushData?.meta?.statusCode !== 200 || !leadPushData?.data?.length) {
                throw ResponseFormatter.getFormattedError("MLPRS005", MessageConstants.NO_DATA_FOUND);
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
                ResponseFormatter.getFormattedError("HLPRS014", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async *generateItmsFailedCsvStream(records: Array<any>) {
        yield "ITMS Ticket Id, Visit Id, Prev Policy Number, Policy Medium, Source, Sub Source, Dealer Id, Plan Name, Insurer Name, Policy Start Date, Policy End Date\n";
        for (const record of records) {
            yield `${record.hv_ticket_id || ""},${record.hv_visit_id || ""},${record.hv_previous_policy_no || ""},${
                record.hv_policy_medium || ""
            },${record.hv_source || ""},${record.hv_sub_source || ""},${record.dealerId || ""},${record.plan || ""},${
                record.insurerName || ""
            },${record.policyStartDate || ""},${record.policyEndDate || ""}\n`;
        }
    }
}
