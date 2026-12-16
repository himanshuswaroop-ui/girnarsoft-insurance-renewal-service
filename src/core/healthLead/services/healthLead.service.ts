import moment = require("moment-timezone");
import { Inject, Injectable } from "@nestjs/common";
import { HealthLeadLMWService } from "./healthLeadLMW.service";
import { HealthLeadLMSService } from "./healthLeadLMS.service";
import { HealthLeadRenewalLMSService } from "./healthLeadRenewalLMS.service";
import { HealthLeadRepository } from "../repositories/healthLead.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { Constants } from "src/config/constants/constants";
import { InvalidInputException } from "src/core/common/exceptions/invalidInputException";
import { HealthFailedLeadRepository } from "../repositories/healthFailedLeads.repository";
import MasterService from "src/core/common/services/master.service";
import {
    IHealthLeadDoc,
    IHealthLMSResponse,
    IHealthLMWResponse,
    IMasterData,
} from "../interfaces/healthLead.interface";
import { MessageConstants } from "src/config/constants/message.constants";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { DateUtility } from "src/lib/dateUtility.lib";
import { IHealthDeadLetterLeadDoc, IHealthFailedLeadDoc } from "../interfaces/healthFailedLead.interface";
import { HealthDeadLetterLeadRepository } from "../repositories/healthDeadLetter.repository";
import { ArrayUtility } from "src/lib/arrayUtility.lib";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { HealthLeadRepushDto } from "../dto/healthLead.dto";
import { ICommunicationB2BData } from "src/core/common/interfaces/IConfig";
import { CommonB2BCommunicationsService } from "src/core/communication/service/common-b2b-communication.service";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { BitlyAutoGenConsumeData } from "src/core/bitly/dto/bitly-autogen.dto";
import { RenewalNoticeRepository } from "src/core/renewalNotice/repositories/renewalNoticeModule.repository";
import { HealthLeadRenewBuyValidationService } from "./healthLead.RenewBuy.Validation.service";

@Injectable()
export class HealthLeadService {
    constructor(
        private healthLeadRepository: HealthLeadRepository,
        private healthLeadLMWService: HealthLeadLMWService,
        private healthLeadLMSService: HealthLeadLMSService,
        private healthLeadRenewalLMSService: HealthLeadRenewalLMSService,
        private healthFailedLeadRepository: HealthFailedLeadRepository,
        private healthDeadLetterRepo: HealthDeadLetterLeadRepository,
        private masterService: MasterService,
        private encryptionService: EncryptionService,
        private configRepository: ConfigRepository,
        private commanB2BCommunicationsService: CommonB2BCommunicationsService,
        private channelPartnerAPIService: ChannelPartnerAPIService,
        private rabbitMqClient: RabbitMqClient,
        private renewalNoticeRepository: RenewalNoticeRepository,
        private healthLeadRenewBuyValidationService: HealthLeadRenewBuyValidationService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async processConsumerData(leadData: IHealthLeadDoc) {
        let data: IHealthLeadDoc;
        const leadAuditSnapshot = this.cloneLeadForRenewBuyAudit(leadData);
        try {
            data = await this.checkAndCreateLeadData(leadData);
            if (data?.status?.toUpperCase() === Constants.LEAD_PUSH_STATUS.SUCCESS) {
                await this.healthLeadRenewBuyValidationService.captureRenewBuyLeadAudit(leadAuditSnapshot, data);
                return Promise.resolve({
                    success: true,
                    reQueue: false,
                    responseData: data,
                });
            }

            if (data.retry > Constants.RABBITMQ.RETRY_COUNT) {
                await this.healthLeadRenewBuyValidationService.captureRenewBuyLeadAudit(leadAuditSnapshot, data);
                return Promise.resolve({
                    success: false,
                    reQueue: false,
                    responseData: data,
                });
            }

            await this.processLeadPush(data);
            await this.updateAllFailedLeadsStatus(data);
            await this.healthLeadRenewBuyValidationService.captureRenewBuyLeadAudit(leadAuditSnapshot, data);
            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: data,
            });
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ processConsumerData ~ err:", err);
            await this.healthLeadRenewBuyValidationService.captureRenewBuyLeadAudit(
                leadAuditSnapshot,
                data || leadData,
                Constants.LEAD_PUSH_STATUS.FAILED,
                err,
            );
            return Promise.resolve({
                success: false,
                reQueue: false,
                responseData: data,
            });
        }
    }

    private cloneLeadForRenewBuyAudit(leadData: IHealthLeadDoc): IHealthLeadDoc {
        try {
            return JSON.parse(JSON.stringify(leadData));
        } catch (error) {
            this.logger.error("HealthLeadService ~ cloneLeadForRenewBuyAudit ~ error:", error);
            return { ...leadData };
        }
    }

    async checkAndCreateLeadData(data: IHealthLeadDoc) {
        try {
            data.bitly_status = {
                uploaded: {
                    status: data?.bitly_url ? 2 : "",
                },
                auto_generated: {
                    status: "",
                },
            };
            if (data?.order?.order_details[1]?.type === "corona_kavach") {
                return { ...data, status: Constants.LEAD_PUSH_STATUS.SUCCESS };
            }
            const existingLead = await this.healthLeadRepository.findOne({ itms_ticket_id: data.itms_ticket_id });
            if (existingLead == null) {
                data.stage =
                    !ValidationUtility.isset(data.stage) || data.stage === null
                        ? Constants.HEALTH_LEAD_STAGES.INITIATED.code
                        : Number(data.stage);
                data.retry = !ValidationUtility.isset(data.retry) || data.retry === null ? 0 : data.retry;
                data.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;
                const savedLead = await this.healthLeadRepository.create(data);
                data._id = savedLead._id;
            } else if (existingLead?.status?.toUpperCase() === Constants.LEAD_PUSH_STATUS.SUCCESS) {
                return Promise.resolve(existingLead);
            } else if (existingLead?.status?.toUpperCase() === Constants.LEAD_PUSH_STATUS.IN_PROGRESS) {
                throw ResponseFormatter.getFormattedError("HLS013", MessageConstants.QUEUE_DATA_IN_PROGRESS);
            } else {
                data = existingLead;
                data.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;
            }
            return Promise.resolve(data);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ checkAndCreateLeadData ~ err:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateLeadAndSaveError(lead: IHealthLeadDoc, error: any) {
        try {
            lead.stageError = JSON.stringify(error);
            lead.retry = lead.retry + 1;
            lead.errorMsg = error.message;
            lead.error_code = error.code;
            await this.healthLeadRepository.updateById(lead._id, {
                stageError: lead.stageError,
                retry: lead.retry,
                status: Constants.LEAD_PUSH_STATUS.FAILED,
                errorMsg: lead.errorMsg,
                error_code: lead.error_code,
            });
            const failedLead: IHealthFailedLeadDoc = {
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
            await this.healthFailedLeadRepository.insertOrUpdateDocument(lead.itms_ticket_id, failedLead);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ updateLeadAndSaveError ~ err:", err);
            return Promise.resolve(true);
        }
    }

    async prepareAndValidateLeadData(lead: IHealthLeadDoc) {
        try {
            await this.piInfoValidation(lead);
            await this.updateAgeofMembers(lead);
            const businessSource = await this.getBusinessSource(
                lead.creationData.source,
                lead.creationData.sub_source,
                lead.creationData?.dealer_id,
            );
            // const isB2CLead = await this.checkIfDialerLead(lead);
            const isB2CLead = businessSource === Constants.businessSource.B2C;
            lead.isB2CLead = isB2CLead;
            lead.isDealerMobileSameAsProposer = false;
            lead.isDealerEmailSameAsProposer = false;
            lead.business_source = businessSource;

            const dealerInfo = await this.processDealerData(lead);
            await this.processRenewalNotice(lead);

            lead.stage = Constants.HEALTH_LEAD_STAGES.VALIDATION.code;
            await this.healthLeadRepository.updateById(lead._id, {
                stage: lead.stage,
                account_uuid: lead.account_uuid,
                renewal_doc_url: lead.renewal_doc_url,
                renewal_doc_url_present: lead.renewal_doc_url_present,
                isB2CLead: isB2CLead,
                isDealerMobileSameAsProposer: lead.isDealerMobileSameAsProposer,
                isDealerEmailSameAsProposer: lead.isDealerEmailSameAsProposer,
                dealerInfo: dealerInfo,
                business_source: businessSource,
            });
            return Promise.resolve(true);
        } catch (error) {
            this.logger.error("🚀 ~ HealthLeadService ~ prepareAndValidateLeadData ~ error:", error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            const errorObj = ResponseFormatter.getFormattedError(
                "HLS003",
                MessageConstants.INVALID_PI_INFO,
                JSON.stringify(error),
            );
            return Promise.reject(errorObj);
        }
    }

    private async processDealerData(lead: IHealthLeadDoc) {
        let dealerInfo: any = {};
        if (lead?.creationData?.dealer_id) {
            dealerInfo = await this.getReportingManagerUUID(String(lead.creationData.dealer_id), lead.itms_ticket_id);
            if (dealerInfo?.reportingManagerUUID) {
                lead.account_uuid = dealerInfo.reportingManagerUUID;
            }
            // Decrypt dealer mobile and email if encrypted before comparison
            let dealerMobile = dealerInfo?.mobile;
            let dealerEmail = dealerInfo?.email;
            const decryptObj: any = {};

            if (dealerMobile && !ValidationUtility.isMobile(dealerMobile)) {
                decryptObj.mobile = dealerMobile;
            }
            if (dealerEmail && !ValidationUtility.isEmail(dealerEmail)) {
                decryptObj.email = dealerEmail;
            }

            if (Object.keys(decryptObj).length > 0) {
                try {
                    const decryptedData = await this.encryptionService.getDecrypt(
                        decryptObj,
                        String(lead.itms_ticket_id),
                    );
                    if (decryptedData?.mobile) {
                        dealerMobile = decryptedData.mobile;
                    }
                    if (decryptedData?.email) {
                        dealerEmail = decryptedData.email;
                    }
                } catch (error) {
                    this.logger.error(
                        "🚀 ~ HealthLeadService ~ processDealerData ~ dealer mobile/email decryption error:",
                        error,
                    );
                }
            }
            if (dealerMobile === lead.proposer_details.mobile) {
                lead.isDealerMobileSameAsProposer = true;
            }
            if (dealerEmail === lead.proposer_details.email) {
                lead.isDealerEmailSameAsProposer = true;
            }
        }
        return dealerInfo;
    }

    private async processRenewalNotice(lead: IHealthLeadDoc) {
        const renewalNoticeDoc = await this.renewalNoticeRepository.findOne({
            itms_ticket_id: lead.itms_ticket_id,
            cron_code: {
                $in: [
                    Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW,
                    Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_ITMS,
                ],
            },
        });
        if (renewalNoticeDoc) {
            lead.renewal_doc_url = renewalNoticeDoc?.s3_url;
            lead.renewal_doc_url_present = true;
            this.markRenewalNoticeSuccess(lead.itms_ticket_id);
        }
    }

    async updateAgeofMembers(lead: IHealthLeadDoc) {
        try {
            if (ValidationUtility.issetNested(lead, "proposer_details", "dob") && lead?.proposer_details?.dob) {
                const updatedProposerAge = DateUtility.getDateDifference(
                    moment(lead.proposer_details.dob),
                    moment(),
                    "years",
                );
                lead.proposer_details.age = Math.floor(Number(updatedProposerAge));
            }
            if (ValidationUtility.issetNested(lead, "member_details") && Object.keys(lead.member_details).length > 0) {
                for (const memberKey in lead.member_details) {
                    if (Object.prototype.hasOwnProperty.call(lead.member_details, memberKey)) {
                        const member = lead.member_details[memberKey];
                        const updatedMemberAge = DateUtility.getDateDifference(moment(member.dob), moment(), "years");
                        member.age = Math.floor(Number(updatedMemberAge));
                    }
                }
            }
            if (ValidationUtility.issetNested(lead, "nominee_details", "dob") && lead?.nominee_details?.dob) {
                const updatedNomineeAge = DateUtility.getDateDifference(
                    moment(lead.nominee_details.dob),
                    moment(),
                    "years",
                );
                lead.nominee_details.age = updatedNomineeAge;
            }
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ updateAgeofMembers ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const errorObj = ResponseFormatter.getFormattedError(
                "HLS002",
                MessageConstants.AGE_UPDTAE_ERROR,
                JSON.stringify(err),
            );
            return Promise.reject(errorObj);
        }
    }

    private async getReportingManagerUUID(dealer_id: string, itms_ticket_id: number) {
        try {
            const dealerInfo = await this.channelPartnerAPIService.getDealerDetailsV3(
                Constants.MODULE_NAMES.HEALTH_LEAD,
                { dealer_id: dealer_id, getAgentMapping: true },
                String(itms_ticket_id),
            );
            if (dealerInfo && dealerInfo?.team_rm_mapping && dealerInfo.team_rm_mapping.length) {
                const teamData = dealerInfo.team_rm_mapping.find((rm: any) => rm.product_id === 2);
                if (teamData) {
                    return Promise.resolve({
                        reportingManagerUUID: teamData.reporting_manager_uuid,
                        mobile: dealerInfo.mobile,
                        gcd_code: dealerInfo.gcd_code,
                        email: dealerInfo.email,
                    });
                }
            }
            throw ResponseFormatter.getFormattedError("HLS022", "Could Not found reporting managers UUID");
        } catch (error) {
            this.logger.error(" ~ HealthLeadService ~ getReportingManagerUUID ~ err:", error);
        }
    }

    private async piInfoValidation(lead: IHealthLeadDoc) {
        try {
            let decryptObj: any = {};
            if (
                lead.proposer_details &&
                lead.proposer_details.mobile &&
                !ValidationUtility.isMobile(lead.proposer_details.mobile)
            ) {
                decryptObj.mobile = lead.proposer_details.mobile;
            }
            if (
                lead.proposer_details &&
                lead.proposer_details.email &&
                !ValidationUtility.isEmail(lead.proposer_details.email)
            ) {
                decryptObj.email = lead.proposer_details.email;
            }

            if (Object.keys(decryptObj).length > 0) {
                decryptObj = await this.encryptionService.getDecrypt(decryptObj, String(lead.itms_ticket_id));
                if (decryptObj && decryptObj.mobile) {
                    lead.proposer_details.mobile = decryptObj.mobile;
                }
                if (decryptObj && decryptObj.email) {
                    lead.proposer_details.email = decryptObj.email;
                }
            }
            return Promise.resolve(true);
        } catch (error) {
            this.logger.error("🚀 ~ HealthLeadService ~ piInfoValidation ~ error:", error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS003", MessageConstants.INVALID_PI_INFO, JSON.stringify(error)),
            );
        }
    }

    async processLeadForMaster(lead: IHealthLeadDoc) {
        try {
            const insurerSlug = lead.order.order_details[1].insurer_slug;
            const planId = Number(lead.order.order_details[1].plan_id);
            if (ValidationUtility.isEmpty(planId) || Number(planId) === 0 || ValidationUtility.isEmpty(insurerSlug)) {
                throw new InvalidInputException(MessageConstants.PLAN_INSURER_MISSING);
            }
            const masterServiceResponse: IMasterData = await this.masterService.getInsurerMasterOccupationRelations(
                insurerSlug,
                planId,
                "insurer",
                String(lead.itms_ticket_id),
            );
            if (masterServiceResponse && masterServiceResponse.data) {
                const masterData = JSON.parse(JSON.stringify(masterServiceResponse?.data));
                // Loop through all insurer keys (star, maxbupa, aditya etc)
                for (const insurerKey in masterData) {
                    if (masterData[insurerKey]) {
                        // Loop through all plan IDs (464 etc)
                        for (const planId in masterData[insurerKey]) {
                            if (masterData[insurerKey][planId]?.insurers) {
                                masterData[insurerKey][planId].insurers = masterData[insurerKey][planId].insurers.map(
                                    (insurer) => {
                                        const { health, validationRules, ...rest } = insurer;
                                        return rest;
                                    },
                                );
                            }
                        }
                    }
                }

                lead.stage = Constants.HEALTH_LEAD_STAGES.MASTER_SUCCESS.code;
                lead.masterData = masterData;
                lead.order.order_details[1].insurer_name = await this.getInsurerName(lead) || lead.order.order_details[1].insurer_name;
                await this.healthLeadRepository.updateById(lead._id, {
                    stage: lead.stage,
                    masterData: lead.masterData,
                    order: lead.order,
                });
                return Promise.resolve(masterData);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "HLS005",
                    MessageConstants.INVALID_MASTER_RESPONSE,
                    JSON.stringify(masterServiceResponse),
                ),
            );
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ processLeadForMaster ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getInsurerName(lead: IHealthLeadDoc) {
        try {
            return await this.masterService.getHealthInsurerName(
                lead.order.order_details[1].insured_id,
                lead.itms_ticket_id,
            );
        } catch (error) {
            this.logger.error(" ~ HealthLeadService ~ getInsurerName ~ err:", error);
            return "";
        }
    }

    async processLeadAtLMW(lead: IHealthLeadDoc) {
        try {
            const lmwResponse: IHealthLMWResponse = await this.healthLeadLMWService.createLMWLead(lead);
            lead.lmw_mongo_id = lmwResponse.lmw_mongo_id;
            lead.selected_quotes = lmwResponse.selected_quotes;
            lead.lmw_response = lmwResponse;
            lead.stage = Constants.HEALTH_LEAD_STAGES.LMW_SUCCESS.code;
            await this.healthLeadRepository.updateById(lead._id, {
                lmw_mongo_id: lead.lmw_mongo_id,
                selected_quotes: lead.selected_quotes,
                previous_policy_details: lead.previous_policy_details,
                lmw_response: lead.lmw_response,
                stage: lead.stage,
            });
            await this.publishPolicyDocumentSyncEvent(lead);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ processLeadAtLMW ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processLeadAtLMS(lead: IHealthLeadDoc) {
        try {
            // const dialerLead = await this.checkIfDialerLead(lead);
            const updateObj: any = {};
            const dialerLead = lead.business_source === Constants.businessSource.B2C;
            const ulmsSuccess = await this.pushLeadToULMS(lead, dialerLead);
            const renewalLmsSuccess = await this.pushLeadToRenewalLMS(lead);
            console.log("ulmsSuccess", ulmsSuccess);
            console.log("renewalLmsSuccess", renewalLmsSuccess);
            // Update stage to LMS_SUCCESS only after both APIs complete
            if (!ulmsSuccess || !renewalLmsSuccess) {
                throw ResponseFormatter.getFormattedError("HLS008", "LMS creation failed");
            }
            lead.stage = Constants.HEALTH_LEAD_STAGES.LMS_SUCCESS.code;
            updateObj.stage = Constants.HEALTH_LEAD_STAGES.LMS_SUCCESS.code;

            await this.healthLeadRepository.updateById(lead._id, updateObj);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ processLeadAtLMS ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async pushLeadToULMS(lead: IHealthLeadDoc, dialerLead: boolean) {
        try {
            const updateObj: any = {
                lms_lead_id: 0,
                lms_response: null,
            };
            if (dialerLead && !lead.lms_lead_id) {
                const lmsResponse: IHealthLMSResponse = await this.healthLeadLMSService.pushRenewalLeadsToLMS(lead);
                lead.lms_lead_id = lmsResponse.lead_id;
                lead.lms_response = lmsResponse;
                updateObj.lms_lead_id = lmsResponse.lead_id;
                updateObj.lms_response = lmsResponse;
            } else if (dialerLead && lead.lms_lead_id) {
                // Skip dialer LMS call if already successful
                updateObj.lms_lead_id = lead.lms_lead_id;
                updateObj.lms_response = lead.lms_response;
            } else {
                // Not a dialer lead, set dummy response
                lead.lms_lead_id = 0;
                lead.lms_response = { lead_id: 0, status: "Not a Dialer Lead." };
                updateObj.lms_lead_id = 0;
                updateObj.lms_response = { lead_id: 0, status: "Not a Dialer Lead." };
            }
            await this.healthLeadRepository.updateById(lead._id, updateObj);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ pushLeadToULMS ~ err:", err);
            return Promise.resolve(false);
        }
    }

    private async pushLeadToRenewalLMS(lead: IHealthLeadDoc) {
        try {
            if (lead.renewal_lms_id || lead.business_source === Constants.businessSource.PARTNER) {
                return Promise.resolve(true);
            }
            const updateObj: any = {
                renewal_lms_id: 0,
                renewal_lms_response: null,
            };
            // Call renewal LMS for ALL leads (skip if already called: renewal_lms_id > 0)
            const renewalLmsResult = await this.healthLeadRenewalLMSService.pushLeadToRenewalLMS(lead);
            lead.renewal_lms_id = renewalLmsResult.renewal_lms_id;
            lead.renewal_lms_response = renewalLmsResult.renewal_lms_response;
            updateObj.renewal_lms_id = renewalLmsResult.renewal_lms_id;
            updateObj.renewal_lms_response = renewalLmsResult.renewal_lms_response;
            await this.healthLeadRepository.updateById(lead._id, updateObj);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ pushLeadToRenewalLMS ~ err:", err);
            return Promise.resolve(false);
        }
    }

    async updateLMSIdInLMW(lead: IHealthLeadDoc, visit_id: string, lead_id: number, renewal_lms_lead_id: number) {
        try {
            if (!lead.lms_lead_id && !lead.renewal_lms_id) {
                return Promise.resolve(true);
            }
            const updateResponse = await this.healthLeadLMWService.updateLMSIdInLMW(
                lead,
                visit_id,
                lead_id,
                renewal_lms_lead_id,
            );
            lead.stage = Constants.HEALTH_LEAD_STAGES.LMW_UPDATE.code;
            const updateObj = {
                stage: Constants.HEALTH_LEAD_STAGES.LMW_UPDATE.code,
            };

            await this.healthLeadRepository.updateById(lead._id, updateObj);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ updateLMSIdInLMW ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async checkIfDialerLead(data: IHealthLeadDoc) {
        try {
            let dialerLead = false;
            const conditions = {
                config_name: Constants.DB_CONFIG_KEYS.HEALTH_RENEWAL_DIALER_ELIGIBLE_CONFIG,
            };
            const [configData]: any = await this.configRepository.find(conditions);
            if (configData?.config_value) {
                if (
                    ArrayUtility.isInArray(data.creationData.source.toUpperCase(), configData.config_value.sourceArray)
                ) {
                    dialerLead = true;
                }
                if (ArrayUtility.isInArray(data.creationData.dealer_name, configData.config_value.eligibleDealerName)) {
                    dialerLead = true;
                }
                if (ArrayUtility.isInArray(data.creationData.dealer_id, configData.config_value.eligibleDealerIds)) {
                    dialerLead = true;
                }
            }
            return dialerLead;
        } catch (error) {
            this.logger.error("🚀 ~ HealthLeadService ~ checkIfDialerLead ~ error:", error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async updateAllFailedLeadsStatus(lead: IHealthLeadDoc) {
        try {
            const condition = { itms_ticket_id: lead.itms_ticket_id };
            const updateObj = { status: 1 };
            await this.healthFailedLeadRepository.updateMany(condition, updateObj);
            return Promise.resolve({ status: true });
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ updateAllFailedLeadsStatus ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processDlqData(data: IHealthLeadDoc) {
        try {
            const deadLetterData: IHealthDeadLetterLeadDoc = {
                itms_ticket_id: data?.itms_ticket_id,
                data,
                status: 0,
            };
            await this.healthDeadLetterRepo.create(deadLetterData);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("🚀 ~ HealthLeadService ~ processDlqData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processLeadPush(data: IHealthLeadDoc) {
        try {
            switch (data.stage) {
                case 0: {
                    console.log(" Executing inital Stage : 0");
                    const initalResponse = await this.prepareAndValidateLeadData(data);
                }
                //fallthrough
                case 1: {
                    console.log("Executing master data stage : 1");
                    const masterServiceResp = await this.processLeadForMaster(data);
                }
                //fallthrough
                case 2: {
                    console.log("Executing LMW lead creation stage : 2");
                    const lmwResponse = await this.processLeadAtLMW(data);
                }
                //fallthrough
                case 3: {
                    console.log("Executing LMS lead creation stage : 3 ");
                    const lmsResponse = await this.processLeadAtLMS(data);
                }
                //fallthrough
                case 4: {
                    console.log("Updating lms in lmw stage : 4");
                    const updateResponse = await this.updateLMSIdInLMW(
                        data,
                        data.lmw_mongo_id,
                        data.lms_lead_id,
                        data.renewal_lms_id,
                    );
                }
                //fallthrough
                case 5: {
                    console.log("Updating lms in lmw stage : 5");
                    const communicationData = await this.prepareAndPushDataforB2BCommunication(data);
                }
            }
            await this.pushInsurerOfflineLinkGenEvent(data);
            return Promise.resolve({ status: true, message: "Lead Push successfull" });
        } catch (err) {
            let errObj = ResponseFormatter.getFormattedError(
                "HLS021",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(err),
            );
            if (err.code && err.message) {
                errObj = err;
            }
            await this.updateLeadAndSaveError(data, errObj);
            return Promise.reject(errObj);
        }
    }

    async repushHealthLead(reqBody: HealthLeadRepushDto) {
        try {
            const healthLeadDbRecord: any = await this.healthLeadRepository.findOne({
                itms_ticket_id: reqBody.itms_ticket_id,
            });
            if (ValidationUtility.isEmpty(healthLeadDbRecord)) {
                // no data found
                throw ResponseFormatter.getFormattedError("HLS015", MessageConstants.NO_DATA_FOUND);
            }
            if ([Constants.LEAD_PUSH_STATUS.SUCCESS].includes(healthLeadDbRecord?.status?.toString())) {
                // success do not proceed, in progress already
                throw ResponseFormatter.getFormattedError("HLS016", MessageConstants.LEAD_SUCCESS);
            }
            healthLeadDbRecord.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;

            const leadPushStatus = await this.processLeadPush(healthLeadDbRecord);
            await this.updateAllFailedLeadsStatus(healthLeadDbRecord);
            return Promise.resolve(leadPushStatus);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS017", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async prepareAndPushDataforB2BCommunication(leadData: IHealthLeadDoc) {
        try {
            if (leadData.status === Constants.LEAD_PUSH_STATUS.SUCCESS) {
                return true;
            }
            if (!leadData.lms_lead_id) {
                const endDate =
                    leadData?.previous_policy_details?.policy_end_date || leadData?.policy_details?.policy_end_date;
                const communicationData: ICommunicationB2BData = {
                    customer_name: leadData?.proposer_details?.full_name,
                    dealer_id: leadData?.creationData?.dealer_id,
                    customer_email: leadData?.proposer_details?.email,
                    previous_insurer_name: leadData?.order?.order_details["1"]?.insurer_name,
                    itms_ticket_id: leadData.itms_ticket_id,
                    expiry_date: endDate ? moment(endDate).format("DD-MMM-YYYY") : "",
                };

                await this.commanB2BCommunicationsService.prepareAndPushDataToQueue(
                    communicationData,
                    Constants.PRODUCT_TYPE_MAPPING.health,
                    Constants.COMMUNICATION_CONFIG_NAME.HEALTH,
                );
            }
            await this.healthLeadRepository.updateById(leadData._id, {
                status: Constants.LEAD_PUSH_STATUS.SUCCESS,
            });
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS018", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async getBusinessSource(source: string, subSource: string, dealerId: string | number): Promise<string> {
        try {
            // Partnership cases (guard against null/undefined source)
            const normalizedSource = (source || "").toUpperCase();
            if (normalizedSource === Constants.businessSource.PARTNER) {
                return Promise.resolve(Constants.businessSource.PARTNER);
            }
            // Fusion cases
            if (subSource && subSource.toUpperCase() === Constants.businessSource.FUSION) {
                return Promise.resolve(Constants.businessSource.FUSION);
            }

            let eligibleDealerIds: string[] = [];
            try {
                const configData = await this.getConfigValues(
                    Constants.DB_CONFIG_KEYS.HEALTH_RENEWAL_DIALER_ELIGIBLE_CONFIG,
                );
                if (configData?.config_value?.eligibleDealerIds) {
                    eligibleDealerIds = configData.config_value.eligibleDealerIds;
                }
            } catch (err) {
                this.logger.error("HealthLeadService ~ getBusinessSource ~ config error:", err);
            }
            // B2C Cases - subSource not CARINFO & dealerId is eligible or blank or empty string
            const isSubSourceNotCarInfo = !subSource || subSource.toUpperCase() !== Constants.subSource.CAR_INFO;
            const isDealerIdEligible =
                !dealerId || dealerId === "" || ArrayUtility.isInArray(dealerId, eligibleDealerIds);

            if (isSubSourceNotCarInfo && isDealerIdEligible) {
                return Promise.resolve(Constants.businessSource.B2C);
            }
            // else B2B
            return Promise.resolve(Constants.businessSource.B2B);
        } catch (error) {
            this.logger.error("HealthLeadService ~ getBusinessSource ~ error:", error);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS023", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async getConfigValues(config_name: string) {
        try {
            const configCondition = {
                productType: Constants.PRODUCT_TYPE_MAPPING.health,
                config_name,
            };
            const [configData] = await this.configRepository.find(configCondition);
            if (!ValidationUtility.isEmpty(configData) && configData?.config_value) {
                return Promise.resolve(configData);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("HLS019", MessageConstants.NO_CONFIG_FOUND));
        } catch (err) {
            this.logger.error("InsurerOfflineLinkAutoGeneration ~ getConfigValues ~ err:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLS020", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async pushInsurerOfflineLinkGenEvent(leadData: IHealthLeadDoc) {
        try {
            const bitlyAutoGenConfig = await this.getConfigValues(Constants.DB_CONFIG_KEYS.BITLY_AUTO_GEN);
            const insurer_id = leadData.order.order_details[1].insured_id;

            let templateUrl = "";
            if (bitlyAutoGenConfig.config_value) {
                templateUrl = bitlyAutoGenConfig.config_value[insurer_id];
            }

            if (!templateUrl) {
                return Promise.resolve(false);
            }
            const bitlyAutoGenObj: BitlyAutoGenConsumeData = {
                id: leadData._id,
                productType: Constants.PRODUCT_TYPE_MAPPING.health,
                insurer_id: Number(insurer_id),
                itms_ticket_id: leadData.itms_ticket_id,
                prev_policy_number:
                    leadData.previous_policy_details.policy_number ?? leadData.policy_details.previous_policy_no,
                policy_end_date:
                    leadData.previous_policy_details.policy_end_date ?? leadData.policy_details.policy_end_date,
                proposer_dob: leadData.proposer_details.dob,
                templateUrl: templateUrl,
            };
            this.rabbitMqClient.producer(null, null, bitlyAutoGenObj, Constants.QUEUE_CONFIG.renewalBitlyLinkAutoGen);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("HealthLeadService ~ pushInsurerOfflineLinkGenEvent ~ err:", err);
            return Promise.resolve(false);
        }
    }

    private async markRenewalNoticeSuccess(itms_ticket_id: number) {
        try {
            await this.renewalNoticeRepository.updateMany(
                { itms_ticket_id: itms_ticket_id, cron_code: { $ne: Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT } },
                {
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                    cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW,
                },
            );
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error(" HealthLeadService ~ markRenewalNoticeSuccess ~ err:", err);
            return Promise.resolve(true);
        }
    }

    private async publishPolicyDocumentSyncEvent(lead: IHealthLeadDoc) {
        const policyDocumentLink = lead?.previous_policy_details?.file_name;
        if (!policyDocumentLink || policyDocumentLink.includes("amazonaws.com")) {
            return;
        }

        await this.rabbitMqClient.producer(
            Constants.QUEUE_CONFIG.policyDocumentSyncExchange,
            Constants.QUEUE_CONFIG.policyDocumentSyncRoutingKey,
            {
                lob: Constants.PRODUCT_TYPE_MAPPING.health,
                lmw_mongo_id: lead.lmw_mongo_id,
                itms_ticket_id: lead.itms_ticket_id,
                doc_id: policyDocumentLink,
            },
        );
    }
}
