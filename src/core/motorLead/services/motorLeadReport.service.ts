import moment = require("moment-timezone");
import { Inject, Injectable } from "@nestjs/common";
import { isValidObjectId } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { find, findKey } from "lodash";
import { Constants } from "src/config/constants/constants";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { MotorFailedLeadRepository } from "../repositories/motorFailedLead.repository";
import { MotorLeadListDto, MotorLeadReportDto } from "../dto/motorLeadReport.dto";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MotorLeadCountRepository } from "../repositories/motorLeadCount.repository";
import { MotorLeadCountDto } from "../dto/motorLead.dto";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import { RenewalNoticeRepository } from "src/core/renewalNotice/repositories/renewalNoticeModule.repository";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";

@Injectable()
export class MotorLeadReportService {
    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly motorFailedLeadRepository: MotorFailedLeadRepository,
        private readonly motorLeadCountRepository: MotorLeadCountRepository,
        private readonly itmsPmsApiService: ItmsPmsAPIService,
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
        private readonly configRepository: ConfigRepository,
        private readonly channelPartnerAPIService: ChannelPartnerAPIService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getAllLeads(query: MotorLeadListDto) {
        try {
            const limit = query.limit ?? 20;
            const page_no = query.page_no || 1;
            const sortOptions = { _id: -1 };
            const skipValue = (page_no - 1) * limit;

            const findCondition: any = {};

            if (query.ticket_id) {
                findCondition.itms_ticket_id = query.ticket_id;
            } else if (query.registration_number) {
                findCondition.registration_number = query.registration_number;
            } else if (query.id) {
                findCondition._id = query.id;
            } else {
                if (query.status) findCondition.status = query.status;
                if (query.vehicle_category) findCondition.vehicle_category = query.vehicle_category;
                if (query.prev_policy_type) {
                    findCondition.prev_policy_type = Array.isArray(query.prev_policy_type)
                        ? { $in: query.prev_policy_type }
                        : query.prev_policy_type;
                }

                let startDate = moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");
                let endDate = moment().endOf("month").endOf("day").format("YYYY-MM-DD HH:mm:ss");

                if (query.startDate && query.endDate) {
                    startDate = moment(query.startDate).format("YYYY-MM-DD HH:mm:ss");
                    endDate = moment(query.endDate).endOf("day").format("YYYY-MM-DD HH:mm:ss");
                }

                findCondition.pyp_end_date = {
                    $gte: moment(startDate).format("YYYY-MM-DD"),
                    $lte: moment(endDate).format("YYYY-MM-DD"),
                };
            }

            if (query.business_source === Constants.businessSource.B2B) {
                if (query.request_source === "voicebot" && query.type === "customer") {
                    findCondition.push_lead_to_voicebot = true;
                    findCondition.eligibleForLMS = false;
                } else {
                    findCondition.lms_lead_id = 0;
                }
            } else if (query.business_source === Constants.businessSource.B2C) {
                if (query.request_source === "voicebot" && query.type === "customer") {
                    findCondition.eligibleForLMS = true;
                    findCondition.vehicle_category = "car";
                    findCondition.prev_policy_type = { $in: ["comprehensive", "own_damage"] };
                } else {
                    findCondition.lms_lead_id = { $gt: 0 };
                }
            }
            if (query.specificDealerCases) {
                const conditionObj = {
                    config_name: Constants.DB_CONFIG_KEYS.SPECIFIC_DEALER_FOR_VOICEBOT,
                };
                const [configData]: any = await this.configRepository.find(conditionObj);
                if (
                    ValidationUtility.issetNested(configData, "config_value", "dealer_ids") &&
                    configData.config_value.dealer_ids.length
                ) {
                    findCondition.dealer_id = { $in: configData.config_value.dealer_ids };
                }
            }

            let projections: { [index: string]: number } = {};
            if (query.complete_data_required) {
                projections = {};
            } else if (query.projections) {
                projections = JSON.parse(query.projections);
            } else {
                projections = {
                    visit_id: 1,
                    itms_ticket_id: 1,
                    mobile_number_decrypted: 1,
                    customer_email_decrypted: 1,
                    registration_number: 1,
                    stage: 1,
                    retry: 1,
                    errorMsg: 1,
                    policy_end_date: 1,
                    customer_name: 1,
                    previous_insurer_name: 1,
                    createdAt: 1,
                    updatedAt: 1,
                    status: 1,
                    eligibleForLMS: 1,
                    dealer_id: 1,
                };
            }

            const successResponse = await this.motorLeadRepository.find(
                findCondition,
                projections,
                sortOptions,
                skipValue,
                limit,
            );
            // Batch fetch dealer details for voicebot_b2b requests
            const dealerInfoMap: Map<string | number, { gcd_code: string | null; name: string | null }> = new Map();

            if (query.request_source === "voicebot" && query.business_source === Constants.businessSource.B2B) {
                // Collect all unique dealer_ids
                const dealerIds = [
                    ...new Set(successResponse.map((lead) => lead.dealer_id).filter((dealerId) => dealerId != null)),
                ];

                // Batch fetch all dealer details in parallel
                const dealerDetailsPromises = dealerIds.map((dealerId: string | number) =>
                    this.fetchGcdCodeForLead({ dealer_id: dealerId })
                        .then((info: { gcd_code: string | null; name: string | null } | null) => ({ dealerId, info }))
                        .catch((error: any) => {
                            this.logger.error(`Failed to fetch dealer info for dealer_id ${dealerId}:`, error);
                            return { dealerId, info: null };
                        }),
                );

                const dealerDetailsResults = await Promise.all(dealerDetailsPromises);

                // Create lookup map
                dealerDetailsResults.forEach(
                    ({
                        dealerId,
                        info,
                    }: {
                        dealerId: string | number;
                        info: { gcd_code: string | null; name: string | null } | null;
                    }) => {
                        dealerInfoMap.set(dealerId, info || { gcd_code: null, name: null });
                    },
                );
            }

            const updatedSuccessResponse = successResponse.map((successLead) => {
                const newLead = { ...successLead }._doc;
                newLead.stage = findKey(Constants.MOTOR_LEAD_STAGES, { code: Number(successLead.stage) })
                    ? find(Constants.MOTOR_LEAD_STAGES, { code: Number(successLead.stage) }).name
                    : "Unknown";

                // Assign dealer_info from map if available
                if (query.request_source === "voicebot" && query.business_source === Constants.businessSource.B2B) {
                    newLead.dealer_info = dealerInfoMap.get(successLead.dealer_id) || { gcd_code: null, name: null };
                }

                return newLead;
            });
            const countData = await this.motorLeadRepository.countDocuments(findCondition);

            return { data: updatedSuccessResponse, countData };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLRS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async fetchGcdCodeForLead(lead: any): Promise<{ gcd_code: string | null; name: string | null } | null> {
        try {
            if (!lead.dealer_id) {
                return null;
            }
            const dealerDetails = await this.channelPartnerAPIService.getDealerDetailsV3(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                { dealer_id: String(lead.dealer_id) },
            );
            return {
                gcd_code: dealerDetails?.gcd_code || null,
                name: dealerDetails?.name || null,
            };
        } catch (error) {
            this.logger.error(`Failed to fetch GCD code for dealer_id ${lead.dealer_id}:`, error);
            return null;
        }
    }

    async getAllFailedLeads(query: any) {
        try {
            const limit = 20;
            const page_no = query.page_no || 1;
            const sortOptions = { _id: -1 };
            const skipValue = (page_no - 1) * limit;

            const findCondition: {
                [key: string]: string | number;
            } = {
                status: 0,
            };

            if (query.ticket_id) findCondition.itms_ticket_id = query.ticket_id;
            if (query.lead_id) {
                if (!isValidObjectId(query.lead_id)) {
                    throw ResponseFormatter.getFormattedError("MLRS003", MessageConstants.OBJECT_ID_INVALID);
                }
                findCondition.visit_id = query.lead_id;
            }

            if (query.id) {
                if (!isValidObjectId(query.id)) {
                    throw ResponseFormatter.getFormattedError("MLRS005", MessageConstants.OBJECT_ID_INVALID);
                }
                findCondition._id = query.id;
            }

            let projection: { [index: string]: number } = {};
            if (query.complete_data_required !== 1) {
                if (query.projections) {
                    projection = JSON.parse(query.projections);
                } else {
                    projection = { itms_ticket_id: 1, stage: 1, retry: 1, error: 1, status: 1 };
                }
            }
            const failedResponse = await this.motorFailedLeadRepository.find(
                findCondition,
                projection,
                sortOptions,
                skipValue,
                limit,
            );

            const updatedFailedResponse = failedResponse.map((failedLead: any) => {
                const newLead = { ...failedLead }._doc;
                newLead.stage = findKey(Constants.SME_LEAD_STAGES, { code: Number(failedLead.stage) })
                    ? find(Constants.SME_LEAD_STAGES, { code: Number(failedLead.stage) }).name
                    : "Unknown";
                return newLead;
            });

            const resData = {
                data: updatedFailedResponse,
            };
            return resData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLRS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getLeadCounts(query: MotorLeadReportDto) {
        try {
            let startDate = moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");
            let endDate = moment().endOf("month").endOf("day").format("YYYY-MM-DD HH:mm:ss");
            if (query.startDate && query.endDate) {
                startDate = moment(query.startDate).format("YYYY-MM-DD HH:mm:ss");
                endDate = moment(query.endDate).endOf("day").format("YYYY-MM-DD HH:mm:ss");
            }
            const [itmsLeadCount, successLeads, failedLeads, rnUploadedCount, rnTaggedCount]: any[] =
                await Promise.allSettled([
                    this.motorLeadCountRepository.findOne({
                        insurer_id: 0,
                        expiry_year: moment(startDate).format("YYYY"),
                        expiry_month: moment(startDate).format("MMMM"),
                    }),
                    this.motorLeadRepository.countDocuments({
                        status: Constants.LEAD_PUSH_STATUS.SUCCESS,
                        $or: [
                            {
                                pyp_end_date: {
                                    $gte: moment(startDate).format("YYYY-MM-DD"),
                                    $lte: moment(endDate).format("YYYY-MM-DD"),
                                },
                            },
                            {
                                od_policy_end_date: {
                                    $gte: moment(startDate).format("YYYY-MM-DD"),
                                    $lte: moment(endDate).format("YYYY-MM-DD"),
                                },
                            },
                        ],
                    }),
                    this.motorLeadRepository.countDocuments({
                        status: { $ne: Constants.LEAD_PUSH_STATUS.SUCCESS },
                        $or: [
                            {
                                pyp_end_date: {
                                    $gte: moment(startDate).format("YYYY-MM-DD"),
                                    $lte: moment(endDate).format("YYYY-MM-DD"),
                                },
                            },
                            {
                                od_policy_end_date: {
                                    $gte: moment(startDate).format("YYYY-MM-DD"),
                                    $lte: moment(endDate).format("YYYY-MM-DD"),
                                },
                            },
                        ],
                    }),
                    this.renewalNoticeRepository.countDocs({
                        business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor,
                        cron_code: { $ne: Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT },
                        rn_month: moment(startDate).format("MMMM"),
                        rn_year: moment(startDate).format("YYYY"),
                    }),
                    this.renewalNoticeRepository.countDocs({
                        cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW,
                        business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor,
                        rn_month: moment(startDate).format("MMMM"),
                        rn_year: moment(startDate).format("YYYY"),
                    }),
                ]);
            const response = {
                eligilbleLeadsAtItms: itmsLeadCount?.value?.montly_count,
                pushedLeadsAtItms: itmsLeadCount?.value?.pushedLeadCount,
                successLeads: successLeads?.value,
                failedLeads: failedLeads?.value,
                rnUploadedCount: rnUploadedCount?.value,
                rnTaggedCount: rnTaggedCount?.value,
            };

            return Promise.resolve({ message: "Success", data: response });
        } catch (err) {
            this.logger.error(" ~ MotorLeadReportService ~ getLeadCounts ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLRS005", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async fetchAndSaveMontlyEligibleLeadsCountFromITMS(query: MotorLeadCountDto) {
        try {
            let startDate = moment().startOf("month").format("YYYY-MM-DD");
            let endDate = moment().endOf("month").format("YYYY-MM-DD");
            const insurerId = query.insurer_id ?? 0;
            if (query.month && query.year) {
                startDate = moment(`${query.month} ${query.year}`, "MMMM YYYY").startOf("month").format("YYYY-MM-DD");
                endDate = moment(`${query.month} ${query.year}`, "MMMM YYYY").endOf("month").format("YYYY-MM-DD");
            }

            const reqParams = {
                productType: Constants.PRODUCT_TYPE_MAPPING.motor,
                startDate,
                endDate,
                insurerId,
            };
            const monthlyInsurerWiseCount = await this.itmsPmsApiService.getPolicyCountData(
                Constants.MODULE_NAMES.HEALTH_LEAD,
                reqParams,
            );

            const expiryMonth = moment(startDate).format("MMMM");
            const expiryYear = Number(moment(endDate).format("YYYY"));
            await this.saveMontlyCountData(monthlyInsurerWiseCount, expiryMonth, expiryYear);

            return Promise.resolve({ success: true, message: "Data saved succesfully", data: monthlyInsurerWiseCount });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("MLRS007", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    private async saveMontlyCountData(itmsResponse: any, expiryMonth: string, expiryYear: number) {
        try {
            // save data from ITMS
            const filterObj = {
                insurer_id: itmsResponse.insurerId ?? 0,
                expiry_year: expiryYear,
                expiry_month: expiryMonth,
            };
            const updateObj = {
                montly_count: itmsResponse.eligibleLeadCount,
                pushedLeadCount: itmsResponse.pushedLeadCount,
                failedLeadCount: itmsResponse.failedLeadCount,
            };
            const options = {
                upsert: true,
            };

            await this.motorLeadCountRepository.updateOne(filterObj, updateObj, options);
            return Promise.resolve({ message: "Updation Success" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("MLRS009", MessageConstants.INTERNAL_ERROR, err));
        }
    }
}
