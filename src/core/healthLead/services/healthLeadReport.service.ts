import moment = require("moment-timezone");
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Inject, Injectable } from "@nestjs/common";
import { HealthLeadRepository } from "../repositories/healthLead.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { HealthFailedLeadRepository } from "../repositories/healthFailedLeads.repository";
import { HealthLeadReportDto } from "../dto/healthLeadReport.dto";
import { find, findKey } from "lodash";
import { IHealthLeadStats } from "../interfaces/healthLead.interface";
import { HealthLeadCountDto } from "../dto/healthLead.dto";
import { HealthLeadCountRepository } from "../repositories/healthLeadCount.repository";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import { RenewalNoticeRepository } from "src/core/renewalNotice/repositories/renewalNoticeModule.repository";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";

@Injectable()
export class HealthLeadReportService {
    constructor(
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly healthFailedLeadRepository: HealthFailedLeadRepository,
        private readonly healthLeadCountRepository: HealthLeadCountRepository,
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
        private itmsPmsApiService: ItmsPmsAPIService,
        private readonly configRepository: ConfigRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}
    async returnAllLeads(query: HealthLeadReportDto) {
        try {
            this.logger.info(" healthLeadReportService ~ returnAllLeads ~ query:", query);
            const limit = query.limit ?? 20;
            const page_no = query.page_no || 1;
            const sortOptions = { _id: -1 };
            const skipValue = (page_no - 1) * limit;

            const findCondition: any = {};
            if (query.ticket_id) {
                findCondition.itms_ticket_id = query.ticket_id;
            } else if (query.id) {
                findCondition._id = query.id;
            } else {
                if (query.status) findCondition.status = query.status;
                let startDate = moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");
                let endDate = moment().endOf("month").endOf("day").format("YYYY-MM-DD HH:mm:ss");
                if (query.startDate && query.endDate) {
                    startDate = moment(query.startDate).format("YYYY-MM-DD HH:mm:ss");
                    endDate = moment(query.endDate).endOf("day").format("YYYY-MM-DD HH:mm:ss");
                }
                findCondition["policy_details.policy_end_date"] = {
                    $gte: moment(startDate).format("YYYY-MM-DD"),
                    $lte: moment(endDate).format("YYYY-MM-DD"),
                };
            }

            // if (query.b2cLeads) {
            //     findCondition.lms_lead_id = { $exists: true, $ne: 0 };
            // }

            if (query.business === Constants.businessSource.B2B) {
                findCondition.lms_lead_id = 0;
                if (query.request_source === "voicebot") {
                    // Product shares the monthly cohort for B2B customer calling & we mark
                    // push_lead_to_voicebot = true on those leads, so fetch only those.
                    if (query.type === "customer") {
                        findCondition.push_lead_to_voicebot = true;
                    }

                    // Apply GCD dealer exclusions only for customer type
                    // if (query.type === "customer") {
                    //     //gcd exclusion
                    //     const conditionObj = {
                    //         config_name: Constants.DB_CONFIG_KEYS.HEALTH_GCD_EXCLUSION_VOICEBOT,
                    //     };
                    //     const [configData]: any = await this.configRepository.find(conditionObj);
                    //     if (
                    //         ValidationUtility.issetNested(configData, "config_value", "dealer_ids") &&
                    //         configData.config_value.dealer_ids.length
                    //     ) {
                    //         findCondition.dealer_id = { $nin: configData.config_value.dealer_ids };
                    //     }
                    //     // todo: Leads where customer & Partner number is same
                    //     findCondition.isDealerMobileSameAsProposer = false;
                    // }
                }
            } else if (query.business === Constants.businessSource.B2C || query.b2cLeads) {
                findCondition.lms_lead_id = { $exists: true, $ne: 0 };
            }

            if (query.request_source === "voicebot") {
                findCondition["visit_details.plan_type"] = { $ne: Constants.HEALTH_PLAN_TYPES.PERSONAL_ACCIDENT };
            }

            let projections: { [index: string]: number } = {};
            if (query.projections) {
                projections = JSON.parse(query.projections);
            } else {
                projections = {
                    itms_ticket_id: 1,
                    stage: 1,
                    retry: 1,
                    errorMsg: 1,
                    "previous_policy_details.policy_number": 1,
                    "previous_policy_details.policy_end_date": 1,
                    "proposer_details.full_name": 1,
                    status: 1,
                    "order.order_details.1.insurer_name": 1,
                    createdAt: 1,
                };
            }

            const successResponse = await this.healthLeadRepository.find(
                findCondition,
                projections,
                sortOptions,
                skipValue,
                limit,
            );
            const countData = await this.healthLeadRepository.countDocuments(findCondition);

            const updatedSuccessResponse = successResponse.map((successLead) => {
                const newLead = { ...successLead }._doc;
                newLead.stage = findKey(Constants.HEALTH_LEAD_STAGES, { code: Number(successLead.stage) })
                    ? find(Constants.HEALTH_LEAD_STAGES, { code: Number(successLead.stage) }).name
                    : "Unknown";
                return newLead;
            });
            return { data: updatedSuccessResponse, countData };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLRS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async returnFailedLeads(query: HealthLeadReportDto) {
        try {
            const limit = 20;
            const page_no = query.page_no || 1;
            const sortOptions = { _id: -1 };
            const skipValue = (page_no - 1) * limit;

            const findCondition: { [key: string]: string | number } = { status: 0 };
            if (query.ticket_id) findCondition.itms_ticket_id = query.ticket_id;

            let projection: { [index: string]: number } = {};
            if (query.projections) {
                projection = JSON.parse(query.projections);
            } else {
                projection = { visit_id: 1, itms_ticket_id: 1, stage: 1, retry: 1, error: 1, status: 1 };
            }

            const failedResponse = await this.healthFailedLeadRepository.find(
                findCondition,
                projection,
                sortOptions,
                skipValue,
                limit,
            );
            const updatedFailedResponse = failedResponse.map((failedLead) => {
                const newLead = { ...failedLead }._doc;
                newLead.stage = findKey(Constants.HEALTH_LEAD_STAGES, { code: Number(failedLead.stage) })
                    ? find(Constants.HEALTH_LEAD_STAGES, { code: Number(failedLead.stage) }).name
                    : "Unknown";
                return newLead;
            });
            return updatedFailedResponse;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLRS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getSuccessFailedLeadsCount(query: IHealthLeadStats) {
        try {
            let startDate = moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");
            let endDate = moment().endOf("month").endOf("day").format("YYYY-MM-DD HH:mm:ss");
            if (query.startDate && query.endDate) {
                startDate = moment(query.startDate).format("YYYY-MM-DD HH:mm:ss");
                endDate = moment(query.endDate).endOf("day").format("YYYY-MM-DD HH:mm:ss");
            }
            const [itmsLeadCount, successLeads, failedLeads, rnUploadedCount, rnTaggedCount]: any[] =
                await Promise.allSettled([
                    this.healthLeadCountRepository.findOne({
                        insurer_id: 0,
                        expiry_year: moment(startDate).format("YYYY"),
                        expiry_month: moment(startDate).format("MMMM"),
                    }),
                    this.healthLeadRepository.countDocuments({
                        status: "SUCCESS",
                        "policy_details.policy_end_date": {
                            $gte: moment(startDate).format("YYYY-MM-DD"),
                            $lte: moment(endDate).format("YYYY-MM-DD"),
                        },
                    }),
                    this.healthLeadRepository.countDocuments({
                        status: "FAILED",
                        "policy_details.policy_end_date": {
                            $gte: moment(startDate).format("YYYY-MM-DD"),
                            $lte: moment(endDate).format("YYYY-MM-DD"),
                        },
                    }),
                    this.renewalNoticeRepository.countDocs({
                        business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.health,
                        cron_code: { $ne: Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT },
                        rn_month: moment(startDate).format("MMMM"),
                        rn_year: moment(startDate).format("YYYY"),
                    }),
                    this.renewalNoticeRepository.countDocs({
                        cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW,
                        business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.health,
                        rn_month: moment(startDate).format("MMMM"),
                        rn_year: moment(startDate).format("YYYY"),
                    }),
                ]);

            const responseData = {
                eligilbleLeadsAtItms: itmsLeadCount?.value?.montly_count,
                pushedLeadsAtItms: itmsLeadCount?.value?.pushedLeadCount,
                successLeads: successLeads?.value,
                failedLeads: failedLeads?.value,
                rnUploadedCount: rnUploadedCount?.value,
                rnTaggedCount: rnTaggedCount?.value,
            };

            return Promise.resolve({ message: "Success", data: responseData });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLRS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async fetchAndSaveMontlyEligibleLeadsCountFromITMS(query: HealthLeadCountDto) {
        try {
            let startDate = moment().startOf("month").format("YYYY-MM-DD");
            let endDate = moment().endOf("month").format("YYYY-MM-DD");
            const insurerId = query.insurer_id ?? 0;
            if (query.month && query.year) {
                startDate = moment(`${query.month} ${query.year}`, "MMMM YYYY").startOf("month").format("YYYY-MM-DD");
                endDate = moment(`${query.month} ${query.year}`, "MMMM YYYY").endOf("month").format("YYYY-MM-DD");
            }

            const reqParams = {
                productType: Constants.PRODUCT_TYPE_MAPPING.health,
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

            return Promise.reject(ResponseFormatter.getFormattedError("HLRS005", MessageConstants.INTERNAL_ERROR, err));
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

            await this.healthLeadCountRepository.updateOne(filterObj, updateObj, options);
            return Promise.resolve({ message: "Updation Success" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("HLRS007", MessageConstants.INTERNAL_ERROR, err));
        }
    }
}
