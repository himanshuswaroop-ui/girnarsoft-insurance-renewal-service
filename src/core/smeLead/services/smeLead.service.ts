import { Inject, Injectable } from "@nestjs/common";
import { ISMELeadDoc } from "../interfaces/smeLead.interface";
import { SMELeadRepository } from "../repositories/smeLead.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { ISMEDeadLetterLeadDoc, ISMEFailedLeadDoc } from "../interfaces/smeFailedLead.interface";
import { SMEDeadLetterLeadRepository } from "../repositories/smeDeadLetter.repository";
import { SMEFailedLeadRepository } from "../repositories/smeFailedLead.repository";
import { SMELeadLMWService } from "./smeLeadLMW.service";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import moment = require("moment-timezone");
import { SmeLeadRepushDto } from "../dto/smeLeadReport.dto";
import { SMELeadListingDto } from "../dto/smeLeadListing.dto";
import { DashboardListingDto } from "../dto/dashboard.dto";
import { RenewalIntimationSubmissionDto } from "../dto/renewalIntimationSubmission.dto";
import { UpdateRenewalStatusDto } from "../dto/updateRenewalStatus.dto";

@Injectable()
export class SMELeadService {
    constructor(
        private smeLeadRepository: SMELeadRepository,
        private smeDeadLetterRepo: SMEDeadLetterLeadRepository,
        private smeFailedLeadRepository: SMEFailedLeadRepository,
        private smeLeadLMWService: SMELeadLMWService,
        private readonly channelPartnerAPIService: ChannelPartnerAPIService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private RENEWAL_INITMATION_STATUS = {
        ALL: "All",
        QN: "Quote & Negotiation",
        PD: "Payment Done",
        BOOKED: "Booked",
        WC: "Win - Closed",
        LC: "Lost - Closed",
    };

    async processConsumerData(leadData: ISMELeadDoc) {
        let data: ISMELeadDoc;
        try {
            data = await this.checkAndCreateLeadData(leadData);
            if (data?.status?.toUpperCase() === Constants.LEAD_PUSH_STATUS.SUCCESS) {
                return Promise.resolve({
                    success: true,
                    reQueue: false,
                    responseData: data,
                });
            }
            this.logger.info("In SME Lead service...");

            if (data.retry > Constants.RABBITMQ.RETRY_COUNT) {
                return Promise.resolve({
                    success: false,
                    reQueue: false,
                    responseData: data,
                });
            }

            await this.processLeadPush(data);
            await this.updateAllFailedLeadsStatus(data);
            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: data,
            });
        } catch (err) {
            console.log("~ SMELeadService ~ processConsumerData ~ err:", err);
            return Promise.resolve({
                success: false,
                reQueue: false,
                responseData: data,
            });
        }
    }

    async checkAndCreateLeadData(data: ISMELeadDoc) {
        try {
            const existingLead = await this.smeLeadRepository.findOne({ itms_ticket_id: data.itms_ticket_id });
            if (ValidationUtility.isEmpty(existingLead)) {
                data.stage =
                    !ValidationUtility.isset(data.stage) || data.stage === null
                        ? Constants.SME_LEAD_STAGES.INITIATED.code
                        : Number(data.stage);
                data.retry = !ValidationUtility.isset(data.retry) || data.retry === null ? 0 : data.retry;
                data.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;
                data.renewalStatus = {
                    status: "New",
                    updateLog: [],
                };
                data.pyp_start_date = moment(data.start_date).format("YYYY-MM-DD");
                data.pyp_end_date = moment(data.end_date).format("YYYY-MM-DD");
                const savedLead = await this.smeLeadRepository.create(data);
                data._id = savedLead._id;
            } else if (existingLead?.status?.toUpperCase() === Constants.LEAD_PUSH_STATUS.SUCCESS) {
                return Promise.resolve(existingLead);
            } else {
                data = Object.assign(existingLead, data);
                data.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;
                await this.smeLeadRepository.updateById(existingLead._id, data);
            }
            return Promise.resolve(data);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            const errorObj = ResponseFormatter.getFormattedError(
                "SMELS002",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(error),
            );
            return Promise.reject(errorObj);
        }
    }

    async prepareAndValidateLeadData(lead: ISMELeadDoc) {
        try {
            // check for allowed product type - [fire, workmenCompensation]
            lead.stage = Constants.SME_LEAD_STAGES.VALIDATION.code;
            await this.smeLeadRepository.updateById(lead._id, { stage: lead.stage });
            return Promise.resolve(true);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const errorObj = ResponseFormatter.getFormattedError(
                "SMELS003",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(err),
            );
            return Promise.reject(errorObj);
        }
    }

    async updateLeadAndSaveError(lead: ISMELeadDoc, error: any) {
        try {
            lead.stageError = JSON.stringify(error);
            lead.retry = lead.retry + 1;
            await this.smeLeadRepository.updateById(lead._id, {
                stageError: lead.stageError,
                retry: lead.retry,
                status: Constants.LEAD_PUSH_STATUS.FAILED,
            });
            const failedLead: ISMEFailedLeadDoc = {
                error: {
                    err: lead.stageError,
                    errorMsg: error.message,
                    time: moment().format("YYYY-MM-DD hh:mm:ss"),
                },
                itms_ticket_id: lead.itms_ticket_id,
                stage: lead.stage,
                retry: lead.retry,
                status: 0,
            };
            await this.smeFailedLeadRepository.insertOrUpdateDocument(lead.itms_ticket_id, failedLead);
            return Promise.resolve(true);
        } catch (err) {
            console.error(err);
            return Promise.resolve(true);
        }
    }

    async processLeadForLMW(data: ISMELeadDoc) {
        try {
            const lmwLeadPushResp = await this.smeLeadLMWService.createLeadOnLmw(data);
            data.lmw_mongo_id = lmwLeadPushResp.meta.leadId;
            data.lmw_response = lmwLeadPushResp;
            data.stage = Constants.SME_LEAD_STAGES.LMW_SUCCESS.code;
            await this.smeLeadRepository.updateById(data._id, {
                lmw_mongo_id: data.lmw_mongo_id,
                // previous_policy_details: data.previous_policy_details,
                lmw_response: data.lmw_response,
                stage: data.stage,
                status: Constants.LEAD_PUSH_STATUS.SUCCESS,
            });
            return Promise.resolve(true);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const errorObj = ResponseFormatter.getFormattedError(
                "SMELS004",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(err),
            );
            return Promise.reject(errorObj);
        }
    }

    async updateAllFailedLeadsStatus(data: ISMELeadDoc) {
        try {
            const condition = { itms_ticket_id: data.itms_ticket_id };
            const updateObj = { status: 1 };
            await this.smeFailedLeadRepository.updateMany(condition, updateObj);
            return Promise.resolve({ status: true });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const errorObj = ResponseFormatter.getFormattedError(
                "SMELS005",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(err),
            );
            return Promise.reject(errorObj);
        }
    }

    async processDlqData(data: ISMELeadDoc) {
        try {
            const deadLetterData: ISMEDeadLetterLeadDoc = {
                itms_ticket_id: data?.itms_ticket_id,
                data,
                status: 0,
            };
            await this.smeDeadLetterRepo.create(deadLetterData);
            return Promise.resolve(true);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SMELS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processLeadPush(data: ISMELeadDoc) {
        try {
            switch (data.stage) {
                case 0: {
                    console.log(" Executing inital Stage : 0");
                    const initialResponse = await this.prepareAndValidateLeadData(data);
                }
                //fallthrough
                case 1: {
                    console.log("Executing  data stage : 1");
                    // const lmwServiceResponse = await this.processLeadForLMW(data);  // no need to push data to lmw
                }
            }
            return Promise.resolve({ status: true, message: "Lead Push successfull" });
        } catch (err) {
            if (err.code && err.message) {
                await this.updateLeadAndSaveError(data, err);
                return Promise.reject(err);
            }
            await this.updateLeadAndSaveError(
                data,
                ResponseFormatter.getFormattedError("SMELS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
            return Promise.reject(
                ResponseFormatter.getFormattedError("SMELS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async repushSmeLeads(reqBody: SmeLeadRepushDto) {
        try {
            const smeLeadDbRecord: any = await this.smeLeadRepository.findOne({
                itms_ticket_id: reqBody.itms_ticket_id,
            });
            if (ValidationUtility.isEmpty(smeLeadDbRecord)) {
                // no data found
                throw ResponseFormatter.getFormattedError("SMELS009", MessageConstants.NO_DATA_FOUND);
            }
            if ([Constants.LEAD_PUSH_STATUS.SUCCESS].includes(smeLeadDbRecord?.status?.toString())) {
                // success do not proceed, in progress already
                throw ResponseFormatter.getFormattedError("SMELS010", MessageConstants.LEAD_SUCCESS);
            }
            smeLeadDbRecord.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;
            const leadPushStatus = await this.processLeadPush(smeLeadDbRecord);
            await this.updateAllFailedLeadsStatus(smeLeadDbRecord);
            return Promise.resolve(leadPushStatus);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SMELS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async getDashboardRenewalData(body: DashboardListingDto) {
        try {
            const page = body.page || 1;
            const limit = body.limit || 10;
            const skip = (page - 1) * limit;

            const filters = body.filters || {};
            const queryFilter: any = {};

            // 1. Product Type Filter
            if (filters.productType && filters.productType !== this.RENEWAL_INITMATION_STATUS.ALL) {
                queryFilter.productType = filters.productType;
            }

            // 2. Status Filter
            // 2. Status Filter
            if (filters.status && filters.status !== this.RENEWAL_INITMATION_STATUS.ALL) {
                if (filters.status === "Win Cases") {
                    queryFilter["renewalStatus.status"] = this.RENEWAL_INITMATION_STATUS.WC;
                } else if (filters.status === "Lost Cases") {
                    queryFilter["renewalStatus.status"] = this.RENEWAL_INITMATION_STATUS.LC;
                } else {
                    queryFilter["renewalStatus.status"] = filters.status;
                }
            }
            if (filters.dateRange) {
                const { startDate, endDate } = filters.dateRange;
                if (startDate || endDate) {
                    queryFilter.end_date = {};
                    if (startDate) queryFilter.end_date.$gte = startDate;
                    if (endDate) queryFilter.end_date.$lte = endDate;
                }
            }

            // 4. Search Term Filter
            if (filters.searchTerm) {
                const searchRegex = new RegExp(filters.searchTerm, "i");
                queryFilter.$or = [
                    { "proposerDetails.firstName": searchRegex },
                    { "proposerDetails.lastName": searchRegex },
                    { "prevPolicyDetails.policyNumber": searchRegex },
                    { request_id: searchRegex },
                    { clientName: searchRegex }, // In case clientName matches first/last name
                ];

                // Attempt numeric matching for potential numeric IDs if searchTerm is a valid number
                if (!isNaN(Number(filters.searchTerm))) {
                    queryFilter.$or.push({ itms_ticket_id: Number(filters.searchTerm) });
                }
            }

            const sortOptions = { end_date: 1, _id: 1 };
            const projection = {
                _id: 1,
                request_id: 1,
                itms_ticket_id: 1,
                proposerDetails: 1,
                prevPolicyDetails: 1,
                renewalCommunication: 1, // for submitDate?
                createdAt: 1,
                end_date: 1,
                renewalStatus: 1,
                productType: 1,
                regionalManager: 1,
                zonalManager: 1,
                channel_iam_id: 1,
                sum_insured: 1,
            };

            const [leads, totalRecords] = await Promise.all([
                this.smeLeadRepository.find(queryFilter, projection, sortOptions, skip, limit),
                this.smeLeadRepository.count(queryFilter),
            ]);

            // Map Records with Manager Details
            const leadDocs = leads as any[];
            const mappedRecordsPromise = leadDocs.map(async (lead) => {
                let regionalZonal = "NA | NA";
                if (lead.channel_iam_id) {
                    try {
                        const dealerDetails = await this.channelPartnerAPIService.getDealerDetailsV3("SME", {
                            iam_uuid: lead.channel_iam_id,
                            getAgentMapping: true,
                        });

                        if (dealerDetails && dealerDetails.hierarchy && dealerDetails.hierarchy.products) {
                            const smeProduct = dealerDetails.hierarchy.products.find((p: any) => p.name === "Motor");
                            if (smeProduct && smeProduct.sales_agents && smeProduct.sales_agents.length > 0) {
                                const regionalManager = smeProduct.sales_agents[0].name || "NA";
                                const zonalHeadAgent = smeProduct.sales_agents.find(
                                    (agent: any) => agent.designation_slug === "zonal_head",
                                );
                                const zonalHead = zonalHeadAgent ? zonalHeadAgent.name : "NA";
                                regionalZonal = `${regionalManager} | ${zonalHead}`;
                            }
                        }
                    } catch (error) {
                        // Suppress individual API errors to avoid breaking the entire list
                        console.warn(`Failed to fetch dealer details for lead ${lead._id}:`, error.message);
                    }
                }

                return {
                    id: lead._id.toString(),
                    clientName: `${lead.proposerDetails?.firstName || ""} ${
                        lead.proposerDetails?.lastName || ""
                    }`.trim(),
                    productType: lead.productType || "N/A",
                    policyNumber: lead.prevPolicyDetails?.policyNumber || "N/A",
                    requestId: lead.request_id || lead.itms_ticket_id?.toString() || "N/A",
                    regionalZonal: regionalZonal,
                    expiryDate: lead.end_date ? moment(lead.end_date).format("YYYY-MM-DD") : "N/A",
                    submitDate: lead.createdAt ? moment(lead.createdAt).format("YYYY-MM-DD") : "N/A",
                    payoutStatus: lead.renewalStatus?.status || "New",
                    sumInsured: lead.sum_insured || 0,
                    actionUrl: `/renewal-details/${lead._id}`,
                    renewalCommunication: lead.renewalCommunication || {},
                    renewalStatus: lead.renewalStatus || {},
                };
            });

            const mappedRecords = await Promise.all(mappedRecordsPromise);

            // Fetch KPI Counts
            const kpiFilter = { ...queryFilter };
            delete kpiFilter["renewalStatus.status"]; // Remove status filter for KPI calculation

            const statusAggregation = await this.smeLeadRepository.aggregate([
                { $match: kpiFilter },
                {
                    $group: {
                        _id: "$renewalStatus.status",
                        count: { $sum: 1 },
                    },
                },
            ]);

            const kpiMap: any = {};
            let totalCases = 0;
            statusAggregation.forEach((item: any) => {
                kpiMap[item._id] = item.count;
                totalCases += item.count;
            });

            const kpi = {
                totalCases: totalCases,
                quoteNegotiation: kpiMap[this.RENEWAL_INITMATION_STATUS.QN] || 0,
                paymentDone:
                    (kpiMap[this.RENEWAL_INITMATION_STATUS.PD] || 0) +
                    (kpiMap[this.RENEWAL_INITMATION_STATUS.BOOKED] || 0),
                winCases: kpiMap[this.RENEWAL_INITMATION_STATUS.WC] || 0,
                lostCases: kpiMap[this.RENEWAL_INITMATION_STATUS.LC] || 0,
            };

            const totalPages = Math.ceil(totalRecords / limit);

            return {
                meta: {
                    success: true,
                    timestamp: new Date().toISOString(),
                },
                data: {
                    kpi,
                    tableData: {
                        records: mappedRecords,
                        pagination: {
                            currentPage: Number(page),
                            totalPages,
                            totalRecords,
                            hasNextPage: page < totalPages,
                            hasPrevPage: page > 1,
                        },
                    },
                },
            };
        } catch (error) {
            console.error("Error in getDashboardRenewalData:", error);
            throw ResponseFormatter.getFormattedError(
                "SMELS012",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(error),
            );
        }
    }

    // Deprecated or removed: async getSmeLeadListing(query: SMELeadListingDto) ...

    async getSmeLeadDetails(leadId: string, source?: string) {
        try {
            const projection = {
                _id: 1,
                itms_ticket_id: 1,
                request_id: 1,
                source: 1,
                medium: 1,
                productType: 1,
                policy_mode: 1,
                customer_iam_id: 1,
                start_date: 1,
                end_date: 1,
                status: 1,
                stage: 1,
                productDetails: 1,
                proposerDetails: 1,
                prevPolicyDetails: 1,
                sum_insured: 1,
                renewalStatus: 1,
            };
            const lead = await this.smeLeadRepository.findOne({ _id: leadId }, projection);

            if (!lead) {
                throw ResponseFormatter.getFormattedError("SMELS013", MessageConstants.NO_DATA_FOUND);
            }

            if (source) {
                const renewalCommunication = {
                    source: source,
                    lastOpened: moment().format("YYYY-MM-DD hh:mm:ss"),
                };
                await this.smeLeadRepository.updateById(leadId, { renewalCommunication });
            }

            return lead;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SMELS013", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async submitRenewalIntimation(data: RenewalIntimationSubmissionDto) {
        try {
            const { leadId, proposedSumInsured, claimClosure, claimDetails } = data;

            // Check if lead exists
            const lead: any = await this.smeLeadRepository.findOne({ _id: leadId });
            if (!lead) {
                throw ResponseFormatter.getFormattedError("SMELS014", MessageConstants.NO_DATA_FOUND);
            }

            // Validate Sum Insured
            if (proposedSumInsured) {
                const sumInsured = Number(proposedSumInsured);
                if (isNaN(sumInsured) || sumInsured < 10000 || sumInsured > 100000000) {
                    throw ResponseFormatter.getFormattedError(
                        "SMELS015",
                        "Sum Insured must be between 10,000 and 10,00,00,000",
                    );
                }
            }
            const updateLog = {
                status: "Customer Form Submitted",
                updatedBy: "Customer",
                updatedAt: new Date(),
            };

            const updateData = {
                $set: {
                    "renewalCommunication.customerInput": data,
                    "renewalStatus.status": "Customer Form Submitted",
                },
                $push: { "renewalStatus.updateLog": updateLog },
            };

            await this.smeLeadRepository.updateById(leadId, updateData);

            return Promise.resolve({
                success: true,
                message: "Renewal intimation submitted successfully.",
                data: {
                    submissionId: leadId,
                },
            });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SMELS016", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateRenewalStatus(leadId: string, data: UpdateRenewalStatusDto) {
        try {
            const lead: any = await this.smeLeadRepository.findOne({ _id: leadId });
            if (!lead) {
                throw ResponseFormatter.getFormattedError("SMELS017", MessageConstants.NO_DATA_FOUND);
            }

            const updateLog = {
                status: data.status,
                updatedBy: data.updatedBy,
                remarks: data.remarks,
                updatedAt: new Date(),
            };

            const updateData = {
                $set: {
                    "renewalStatus.status": data.status,
                    "renewalStatus.remarks": data.remarks,
                },
                $push: { "renewalStatus.updateLog": updateLog },
            };

            await this.smeLeadRepository.updateById(leadId, updateData);

            return Promise.resolve({ success: true, message: "Renewal status updated successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SMELS018", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
