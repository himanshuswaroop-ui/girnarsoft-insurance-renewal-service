import { Inject, Injectable } from "@nestjs/common";
import { MotorLeadLMWService } from "./motorLeadLMW.service";
import { MotorLeadLMSService } from "./motorLeadLMS.service";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { MotorFailedLeadRepository } from "../repositories/motorFailedLead.repository";
import { IMotorDeadLetterLeadDoc, IMotorLeadDoc } from "../interfaces/motorLead.interface";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { Constants } from "src/config/constants/constants";
import MasterService from "src/core/common/services/master.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { MotorDeadLetterLeadRepository } from "../repositories/motorDeadLetter.repository";
import moment = require("moment-timezone");
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MotorLeadDto, MotorLeadRepushDto } from "../dto/motorLead.dto";
import { MotorLeadPosService } from "src/core/motorLead/services/motorLeadPos.service";
import { MotorLeadITMSService } from "./motorLeadITMS.service";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { ThirdPartyGetDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { CommonB2BCommunicationsService } from "src/core/communication/service/common-b2b-communication.service";
import { ICommunicationB2BData } from "src/core/common/interfaces/IConfig";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";
import { ArrayUtility } from "src/lib/arrayUtility.lib";
import { MotorOfflineLeadDetailsRepository } from "../repositories/motorOfflineLeadDetails.repository";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { BitlyAutoGenConsumeData } from "src/core/bitly/dto/bitly-autogen.dto";
import { BrokerageServiceAPIService } from "src/core/common/services/brokerageServiceAPI.service";
import { isEmail, isMobilePhone } from "class-validator";
import { RenewalNoticeRepository } from "src/core/renewalNotice/repositories/renewalNoticeModule.repository";
import { MotorLeadValidationService } from "./motorLeadValidation.service";
import { PolicyReaderAPI } from "src/core/common/services/policyReaderAPI.service";
import { unlink } from "fs/promises";
import { MotorLeadUlmsService } from "./motorLeadUlms.service";
import { MotorLeadRenewBuyValidationService } from "./motorLead.RenewBuy.Validation.service";
import { MotorPypParsingService } from "./motorPypParsing.service";

@Injectable()
export class MotorLeadService {
    constructor(
        private motorLeadLMWService: MotorLeadLMWService,
        private motorLeadLMSService: MotorLeadLMSService,
        private motorLeadRepository: MotorLeadRepository,
        private motorDeadLetterRepo: MotorDeadLetterLeadRepository,
        private motorFailedLeadRepository: MotorFailedLeadRepository,
        private motorOfflineLeadDetailsRepository: MotorOfflineLeadDetailsRepository,
        private masterService: MasterService,
        private motorLeadPosService: MotorLeadPosService,
        private motorLeadITMSService: MotorLeadITMSService,
        private encryptionService: EncryptionService,
        private configRepository: ConfigRepository,
        private s3UtilityService: S3UtilityService,
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private commanB2BCommunicationsService: CommonB2BCommunicationsService,
        private channelPartnerAPIService: ChannelPartnerAPIService,
        private rabbitMqClient: RabbitMqClient,
        private brokerageServiceAPIService: BrokerageServiceAPIService,
        private renewalNoticeRepository: RenewalNoticeRepository,
        private motorLeadValidation: MotorLeadValidationService,
        private policyReaderAPI: PolicyReaderAPI,
        private motorLeadUlmsService: MotorLeadUlmsService,
        private motorLeadRenewBuyValidationService: MotorLeadRenewBuyValidationService,
        private motorPypParsingService: MotorPypParsingService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private logHeap(label: string): void {
        try {
            const mem = process.memoryUsage();
            this.logger.info(`HEAP_MONITOR [${label}]`, {
                heapUsed: `${Math.round(mem.heapUsed / 1024 / 1024)}MB`,
                heapTotal: `${Math.round(mem.heapTotal / 1024 / 1024)}MB`,
                rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
            });
        } catch (e) {
            // diagnostic logging must never disrupt the calling flow
        }
    }

    async processConsumerData(lead: IMotorLeadDoc) {
        let data: IMotorLeadDoc;
        try {
            this.logHeap("motorLead:processConsumerData:start");
            data = await this.checkAndCreateLeadData(lead);
            if (data?.status?.toUpperCase() === Constants.LEAD_PUSH_STATUS.SUCCESS) {
                await this.motorLeadRenewBuyValidationService.captureRenewBuyLeadAudit(lead, data);
                return Promise.resolve({
                    success: true,
                    reQueue: false,
                    responseData: data,
                });
            }
            if (data.retry >= Constants.RABBITMQ.RETRY_COUNT) {
                // do not process further,
                await this.motorLeadRenewBuyValidationService.captureRenewBuyLeadAudit(lead, data);
                return Promise.resolve({
                    success: false,
                    reQueue: false,
                    responseData: lead,
                });
            }

            await this.processLeadPush(data);
            await this.updateAllFailedLeadsStatus(data);
            await this.motorLeadRenewBuyValidationService.captureRenewBuyLeadAudit(lead, data);
            this.logHeap("motorLead:processConsumerData:end");
            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: data,
            });
        } catch (err) {
            await this.motorLeadRenewBuyValidationService.captureRenewBuyLeadAudit(
                lead,
                data || lead,
                Constants.LEAD_PUSH_STATUS.FAILED,
                err,
            );
            return Promise.resolve({
                success: false,
                reQueue: false,
                responseData: lead,
            });
        }
    }

    private async updateLeadAndSaveError(lead: IMotorLeadDoc, error: any) {
        try {
            lead.stageError = JSON.stringify(error);
            lead.retry = lead.retry + 1;
            lead.errorMsg = error.message;
            lead.error_code = error.code;
            await this.motorLeadRepository.updateById(lead._id, {
                stageError: lead.stageError,
                retry: lead.retry,
                status: Constants.LEAD_PUSH_STATUS.FAILED,
                errorMsg: lead.errorMsg,
                error_code: lead.error_code,
            });
            const failedLead = {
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
            await this.motorFailedLeadRepository.insertOrUpdateDocument(lead.itms_ticket_id, failedLead);
            return Promise.resolve(true);
        } catch (err) {
            console.error(err);
            return Promise.resolve(true);
        }
    }

    async updateAllFailedLeadsStatus(data: IMotorLeadDoc) {
        try {
            const condition = { itms_ticket_id: data.itms_ticket_id };
            const updateObj = { status: 1 };
            await this.motorFailedLeadRepository.updateMany(condition, updateObj);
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

    private async vehicleInfoValidation(lead: IMotorLeadDoc) {
        try {
            // const vehicleCategory = Constants.vehicleCategoryMapping[lead.vehicle_category.toLowerCase()];
            // if (ValidationUtility.isEmpty(lead.central_version_id) || ValidationUtility.isEmpty(vehicleCategory)) {
            //     return Promise.reject(
            //         ResponseFormatter.getFormattedError("MLS002", "versionId or vehicle category must not be empty"),
            //     );
            // }

            // TODO: validation for motor lead keys here
            const validationResult = await this.motorLeadValidation.validateMotorLead(lead);
            if (!validationResult.status) {
                return Promise.reject(ResponseFormatter.getFormattedError("MLS002", validationResult.message));
            }
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MLS002",
                    MessageConstants.VEHICLE_INFO_VALIDATION_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    private parseJSON(str: string) {
        try {
            return JSON.parse(str);
        } catch {
            return {};
        }
    }

    async checkAndCreateLeadData(data: IMotorLeadDoc) {
        try {
           
            this.logHeap("motorLead:checkAndCreateLeadData:start");
            data.bitly_status = {
                uploaded: {
                    status: data?.bitly_url ? 2 : "",
                },
                auto_generated: {
                    status: "",
                },
            };
            const motorLeadDbRecord: any = await this.motorLeadRepository.find({ itms_ticket_id: data.itms_ticket_id });
            let isDuplicateSuccessLead = false;
            let isDuplicateInProgressLead = false;
            let alreadyExistedLead: any;

            for (const lead of motorLeadDbRecord) {
                const isSuccessLead = lead?.status?.toUpperCase() === Constants.LEAD_PUSH_STATUS.SUCCESS;
                const filters = this.parseJSON(lead?.filters);
                const filterPolicyType = filters?.policyType;
                const previousPolicyType = lead?.prev_policy_type;
                const renewalPolicyType = lead?.renewal_policy_type;
                let isPreviousPolicyTypeSame;

                if (renewalPolicyType) {
                    isPreviousPolicyTypeSame = renewalPolicyType === data?.renewal_policy_type;
                } else {
                    isPreviousPolicyTypeSame = [filterPolicyType, previousPolicyType].includes(
                        data?.renewal_policy_type,
                    );
                }

                if (isSuccessLead && !isDuplicateSuccessLead && isPreviousPolicyTypeSame) {
                    isDuplicateSuccessLead = true;
                    break;
                }

                if (isPreviousPolicyTypeSame) {
                    alreadyExistedLead = lead;
                    if (!isDuplicateInProgressLead) {
                        isDuplicateInProgressLead =
                            lead?.status?.toUpperCase() === Constants.LEAD_PUSH_STATUS.IN_PROGRESS;
                    }
                    break;
                }
            }

            if (isDuplicateSuccessLead) {
                this.logHeap("motorLead:checkAndCreateLeadData:end");
                return Promise.resolve(motorLeadDbRecord);
            } else if (!ValidationUtility.isEmpty(alreadyExistedLead)) {
                data = alreadyExistedLead;
                data.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;
            } else if (isDuplicateInProgressLead) {
                throw ResponseFormatter.getFormattedError("MLS014", MessageConstants.QUEUE_DATA_IN_PROGRESS);
            } else {
                data.stage =
                    !ValidationUtility.isset(data.stage) || data.stage === null
                        ? Constants.MOTOR_LEAD_STAGES.INITIATED.code
                        : Number(data.stage);
                data.retry = !ValidationUtility.isset(data.retry) || data.retry === null ? 0 : data.retry;
                data.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;
                data.vehicle_sub_category = data.vehicle_sub_type || "";
                const savedLead = await this.motorLeadRepository.create(data);
                data._id = savedLead._id;
            }
            this.logHeap("motorLead:checkAndCreateLeadData:end");
            return Promise.resolve(data);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async initialStage(lead: IMotorLeadDoc) {
        try {
            if (lead.retry < Constants.MAX_RETRY_COUNT) {
                // Set default values for dealer comparison fields
                lead.isDealerMobileSameAsProposer = false;
                lead.isDealerEmailSameAsProposer = false;

                // get central_version_id
                const centralVersionId: string = await this.getCentralVersionId(lead);

                if (centralVersionId) {
                    lead.central_version_id = centralVersionId;
                }

                // check vehicle validations
                await this.vehicleInfoValidation(lead);

                // update source and subsource
                const updateRenewalData = await this.updateSourceAndLmsEligibility(lead);

                // Update Mobile and email for offline cases
                if (
                    lead &&
                    lead.policy_medium?.toLowerCase() === Constants.POLICY_MEDIUM.OFFLINE &&
                    lead.eligibleForLMS
                ) {
                    lead = await this.updateOfflineLeadDetails(lead);
                }

                let maskedPolicyDocResponse;
                const isS3PypDoc = Boolean(lead.policy_doc_link?.includes("amazonaws.com"));
                if (isS3PypDoc) {
                    maskedPolicyDocResponse = await this.getMaskedPolicyDocLink(lead);
                }
                let dealerInfo: any = null;
                if (lead.dealer_id && !lead.eligibleForLMS && !this.partnerCase(lead.source)) {
                    // if (lead.dealer_id && !lead.eligibleForLMS) {
                    dealerInfo = await this.getReportingManagerUUID(lead.dealer_id, lead.itms_ticket_id);
                    if (dealerInfo?.reportingManagerUUID) {
                        lead.user_uuid = dealerInfo.reportingManagerUUID;
                    }
                }

                if (maskedPolicyDocResponse?.maskedPolicyDocLink?.length) {
                    lead.masked_policy_doc_link = maskedPolicyDocResponse.maskedPolicyDocLink;
                }

                let sentToParserForEmail = false;

                if (!ValidationUtility.isValidMongoObjectId(lead.customer_email)) {
                    sentToParserForEmail = true;
                }
                const sentToParserForNcb =
                    lead.policy_medium?.toLowerCase() === Constants.POLICY_MEDIUM.OFFLINE &&
                    (lead.renewal_policy_type === Constants.POLICY_TYPE_CONSTANTS.comprehensive ||
                        lead.renewal_policy_type === Constants.POLICY_TYPE_CONSTANTS.own_damage);

                //  parse the policy doc for ncb percent (offline cases) or when lead has invalid email
                if (sentToParserForEmail || sentToParserForNcb) {
                    const parsedResponse = await this.getPolicyDocParsedResponse(
                        lead,
                        sentToParserForNcb,
                        sentToParserForEmail,
                    );

                    if (sentToParserForNcb) {
                        lead.parsed_prev_ncb_percent = parsedResponse?.parsedNcb;
                    }
                    if (sentToParserForEmail) {
                        lead.customer_email = parsedResponse?.email;
                    }
                }

                // decrypt mobile and email (batch decrypt customer and dealer info if dealer exists)
                await this.getDecryptedMobileEmail(lead, dealerInfo);
                lead.stage = Constants.MOTOR_LEAD_STAGES.VALIDATION_SUCCESS.code;
                let filename = lead.renewal_notice_file_name;
                lead.renewal_doc_url = "";
                if (filename && filename !== "") {
                    filename = lead.renewal_notice_file_name.replace(/^[^_]*_[^_]*_/, "");
                    lead.renewal_doc_url = Constants.RENEWAL_NOTICE_BUCKET_BASE_URL + filename;
                    this.markRenewalNoticeSuccess(lead.itms_ticket_id);
                } else {
                    const renewalNoticeDoc = await this.renewalNoticeRepository.findOne({
                        policy_id: lead.itms_ticket_id,
                        cron_code: {
                            $in: [
                                Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW,
                                Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_ITMS,
                            ],
                        },
                    });
                    if (renewalNoticeDoc) {
                        lead.renewal_doc_url = renewalNoticeDoc.s3_url;
                        this.markRenewalNoticeSuccess(lead.itms_ticket_id);
                    }
                }
                const updatedLead = await this.motorLeadRepository.updateById(lead._id, lead);
                return Promise.resolve({ status: true, message: "Successfull" });
            } else {
                throw ResponseFormatter.getFormattedError("MLS022", MessageConstants.MAX_RETRY_REACHED);
            }
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MLS023",
                    MessageConstants.INITIAL_STAGE_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async updateSourceAndLmsEligibility(lead: MotorLeadDto) {
        let eligibleForLMS = false;

        const response = {
            source: lead.source,
            sub_source: lead.sub_source,
            eligibleForLMS: false,
        };

        try {
            const configQuery = {
                config_name: Constants.DB_CONFIG_KEYS.SOURCE_SUBSOURCE_CONFIG,
            };
            const [configData] = await this.configRepository.find(configQuery);
            const sourceSubsource = configData?.config_value;
            if (!sourceSubsource) {
                return response;
            }
            const { B2C, AGENCY, UCD } = sourceSubsource.source;
            const { POS, InsuranceDekho } = sourceSubsource.subSource;

            if (ArrayUtility.isInArray(lead.source, [B2C, AGENCY, UCD])) {
                if (lead.source === B2C) {
                    eligibleForLMS = true;
                } else if (lead?.dealer_id) {
                    const dealerId = Number(lead.dealer_id);
                    const allowedDealerQuery = {
                        config_name: Constants.DB_CONFIG_KEYS.LMS_ALLOWED_DEALERS_MOTOR,
                    };
                    const [allowedDealerConfig] = await this.configRepository.find(allowedDealerQuery);
                    const dealerList = allowedDealerConfig?.config_value?.dealerIds || [];
                    eligibleForLMS = ArrayUtility.isInArray(dealerId, dealerList);
                }
            }
            response.source = eligibleForLMS ? B2C : lead.source;
            response.sub_source = eligibleForLMS
                ? InsuranceDekho
                : lead.source.toUpperCase() === AGENCY
                ? POS
                : lead.sub_source;

            response.eligibleForLMS = eligibleForLMS;
            await this.motorLeadRepository.updateById(lead._id, response);
            Object.assign(lead, response);
            return response;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MLS017",
                    MessageConstants.SOURCE_AND_LMS_ELIGIBILITY_FAILED,
                    detail,
                ),
            );
        }
    }

    async updateOfflineLeadDetails(lead: IMotorLeadDoc) {
        try {
            const itmsLeadsData = await this.motorLeadITMSService.fetchRecordsFromITMS(
                lead.registration_number,
                String(lead.itms_ticket_id),
            );
            let previous_online_itms_ticket_id = 0;
            for (const itmsLead of itmsLeadsData) {
                if (
                    itmsLead &&
                    itmsLead.policyMedium?.toLowerCase() === Constants.POLICY_MEDIUM.ONLINE &&
                    (itmsLead.custMobile !== lead.mobile_number || itmsLead.custEmail !== lead.customer_email)
                ) {
                    const updatedResponse = await this.saveUpdatedOfflineLeadDetails(itmsLead, lead);
                    if (updatedResponse && updatedResponse.mobileNumberEncrypted && updatedResponse.mobileDecrypted) {
                        lead.mobile_number = updatedResponse.mobileNumberEncrypted;
                        lead.mobile_number_decrypted = updatedResponse.mobileDecrypted;
                    }
                    if (updatedResponse && updatedResponse.emailEncrypted && updatedResponse.emailDecrypted) {
                        lead.customer_email = updatedResponse.emailEncrypted;
                        lead.customer_email_decrypted = updatedResponse.emailDecrypted;
                    }
                    previous_online_itms_ticket_id = itmsLead.requestId;
                    break;
                }
            }
            await this.motorLeadRepository.updateById(lead._id, { previous_online_itms_ticket_id });
            return Promise.resolve(lead);
        } catch (error) {
            this.logger.error(" ~ MotorLeadService ~ updateOfflineLeadDetails ~ err:", error);
            return Promise.resolve(lead);
        }
    }

    async saveUpdatedOfflineLeadDetails(itmsLead: any, lead: IMotorLeadDoc) {
        try {
            const updatedResponse = {
                mobileNumberEncrypted: itmsLead.custMobile,
                mobileDecrypted: "",
                emailEncrypted: itmsLead.custEmail,
                emailDecrypted: "",
            };

            await this.decryptUpdatedDetails(updatedResponse, String(lead.itms_ticket_id));
            this.motorLeadITMSService.updateMobileInITMS(String(lead.itms_ticket_id), updatedResponse);

            const createObj = {
                itms_ticket_id: lead.itms_ticket_id,
                online_itms_ticket_id: itmsLead.requestId,
                previous_mobile_number: lead.mobile_number,
                previous_mobile_number_decrypted: lead.mobile_number_decrypted,
                previous_email_id: lead.customer_email,
                previous_email_id_decrypted: lead.customer_email_decrypted,
                updated_mobile_number: updatedResponse.mobileNumberEncrypted,
                updated_mobile_number_decrypted: updatedResponse.mobileDecrypted,
                updated_email_id: updatedResponse.emailEncrypted,
                updated_email_id_decrypted: updatedResponse.emailDecrypted,
            };

            await this.motorOfflineLeadDetailsRepository.create(createObj);
            return Promise.resolve(updatedResponse);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS019", MessageConstants.RENEWAL_DATA_UPDATION_FAILED, detail),
            );
        }
    }

    async masterDataStage(lead: IMotorLeadDoc) {
        try {
            const variant = await this.getVariant(lead);
            lead.masterData = variant;
            lead.fuel_type = variant?.fuel || lead.fuel_type || "";
            lead.seats = variant?.seats || "";
            lead.cc = variant?.cc || "";
            lead.gvw = variant?.gvw || "";
            lead.central_make_id = variant?.make_id || lead.central_make_id || "";
            lead.central_make_name = variant?.make || lead.central_make_name || "";
            lead.central_model_id = this.getModelId(variant, lead);
            lead.central_model_name = variant?.model || lead.central_model_name || "";
            lead.central_version_id = this.getVersionId(variant, lead.central_version_id);
            lead.central_version_name = variant?.variant || lead.central_version_name || "";
            lead.previous_insurer_name = await this.getInsurerName(lead) || lead.previous_insurer_name;
            lead.stage = Constants.MOTOR_LEAD_STAGES.MASTER_SUCCESS.code;
            const updatedLead = await this.motorLeadRepository.updateById(lead._id, lead);
            return Promise.resolve({ status: true, message: "Successfull" });
        } catch (error) {
            this.logger.error(" ~ MotorLeadService ~ masterDataStage ~ err:", error);
            return Promise.resolve({ status: true, message: "Successfull" });
        }
    }

    private async getVariant(lead: IMotorLeadDoc) {
        const versionId = lead.central_version_id;
        const vehicleCategory = Constants.vehicleCategoryMapping[lead.vehicle_category.toLowerCase()];
        const vehicleSubCategory = ValidationUtility.isset(lead.vehicle_sub_category) ? lead.vehicle_sub_category : "";

        if (vehicleCategory === Constants.vehicleCategoryMapping.car) {
            return this.masterService.getVariantCar(versionId, vehicleCategory, String(lead.itms_ticket_id));
        } else {
            const cvInsurerId = 0;
            return this.masterService.getVariant(
                versionId,
                vehicleCategory,
                vehicleSubCategory,
                cvInsurerId,
                String(lead.itms_ticket_id),
            );
        }
    }

    private async getInsurerName(lead: IMotorLeadDoc) {
        try {
            return await this.masterService.getMotorInsurerName(
                lead.previous_insurer_id,
                lead.itms_ticket_id,
            );
        } catch (error) {
            this.logger.error(" ~ MotorLeadService ~ getInsurerName ~ err:", error);
            return "";
        }
    }

    private getModelId(variant: any, lead: IMotorLeadDoc): string {
        if (variant?.parent_model_id && variant.parent_model_id > 0) {
            return variant.parent_model_id;
        }
        return variant?.model_id || lead.central_model_id;
    }

    private getVersionId(variant: any, fallbackVersionId: string): string {
        if (variant?.parentVersionId && variant.parentVersionId > 0) {
            return variant.parentVersionId;
        }
        if (variant?.version_id && variant.version_id > 0) {
            return variant.version_id;
        }
        return fallbackVersionId;
    }

    async lmwLeadCreationStage(lead: IMotorLeadDoc) {
        try {
            const lmwResponse = await this.motorLeadLMWService.processLeadForLMW(lead);
            lead.lmw_mongo_id = lmwResponse.lmwResponse.data.lead_id;
            lead.lmw_response = lmwResponse.lmwResponse;
            lead.stage = Constants.MOTOR_LEAD_STAGES.LMW_SUCCESS.code;
            lead.eligibleForLMS = lmwResponse.lmwLead?.eligibleForLMS;
            await this.motorLeadRepository.updateById(lead._id, {
                lmw_mongo_id: lead.lmw_mongo_id,
                lmw_response: lead.lmw_response,
                stage: lead.stage,
                eligibleForLMS: lead.eligibleForLMS,
            });
            await this.publishPolicyDocumentSyncEvent(lead);
            return Promise.resolve(lmwResponse);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MLS005",
                    MessageConstants.LMW_LEAD_CREATION_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async lmsOrPosLeadCreationStage(lead: IMotorLeadDoc) {
        try {
            if (lead.eligibleForLMS === true) {
                await this.processLMSLead(lead);
            } else {
                await this.processAgencyLead(lead);
            }

            lead.stage = Constants.MOTOR_LEAD_STAGES.LMS_POS_SUCCESS.code;

            // Final update with stage
            const updateLead = await this.motorLeadRepository.updateById(lead._id, {
                lms_lead_id: lead.lms_lead_id,
                status: lead.status,
                lms_response: lead.lms_response,
                stage: lead.stage,
            });

            return Promise.resolve({ status: true, message: "Successful" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MLS006",
                    MessageConstants.LMS_LEAD_CREATION_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    private async processLMSLead(lead: IMotorLeadDoc) {
        const lmsResponse: any = await this.motorLeadLMSService.processLeadForLMS(lead);
        lead.lms_lead_id = lmsResponse.lead_id;
        lead.lms_response = lmsResponse;
        lead.pos_token = "";
        lead.pos_response = "LMS Lead";
    }

    private async processAgencyLead(lead: IMotorLeadDoc) {
        const { pos_token, pos_response } = await this.processPOSLead(lead);
        const ulmsLeadId = await this.processULMSLead(lead);

        // Set default values for LMS fields
        lead.lms_lead_id = 0;
        lead.lms_response = {
            lead_id: 0,
            status: "Agency Lead",
        };
        lead.ulms_lead_id = ulmsLeadId;
        lead.pos_token = pos_token;
        lead.pos_response = pos_response;
    }

    private async processPOSLead(lead: IMotorLeadDoc) {
        // Check if POS API was already successful
        if (!lead.pos_token || lead.pos_token === "") {
            const posResponse = await this.motorLeadPosService.processLeadForPos(lead);
            lead.pos_token = posResponse?.data?.token || "";
            lead.pos_response = posResponse;

            // Update database immediately after POS success
            await this.motorLeadRepository.updateById(lead._id, {
                pos_token: lead.pos_token,
                pos_response: lead.pos_response,
            });
            return {
                pos_token: lead.pos_token,
                pos_response: lead.pos_response,
            };
        }
        return {
            pos_token: lead.pos_token,
            pos_response: lead.pos_response,
        };
    }

    private async processULMSLead(lead: IMotorLeadDoc) {
        // vehicle_category - car and prev_policy_type - comprehensive and own_damage, then proceed for push
        if (
            lead?.vehicle_category?.toLowerCase() === "car" &&
            (lead?.prev_policy_type?.toLowerCase() === "comprehensive" ||
                lead?.prev_policy_type?.toLowerCase() === "own_damage") &&
            lead.source !== "PARTNER"
        ) {
            // Check if ULMS API was already successful
            if (!lead.ulms_lead_id || lead.ulms_lead_id === 0) {
                const ulmsResponse = await this.motorLeadUlmsService.processLeadForUlms(lead);
                lead.ulms_lead_id = ulmsResponse?.payload?.lmsLeadId || 0;

                // Update database immediately after ULMS success
                await this.motorLeadRepository.updateById(lead._id, {
                    ulms_lead_id: lead.ulms_lead_id,
                });
                return ulmsResponse?.payload?.lmsLeadId || 0;
            }
            return lead.ulms_lead_id;
        }
        return -1;
    }

    async lmwLeadUpdateStage(lead: IMotorLeadDoc) {
        try {
            if (
                (lead.lms_lead_id && lead.lms_lead_id !== 0 && lead.eligibleForLMS) ||
                (lead.pos_token && lead.pos_token !== "")
            ) {
                const response = await this.motorLeadLMWService.updateLeadInLMW(lead);
            }
            const updateLead = await this.motorLeadRepository.updateById(lead._id, {
                stage: Constants.MOTOR_LEAD_STAGES.LMW_UPDATE.code,
            });

            return Promise.resolve({ status: true, message: "Successfull" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MLS007",
                    MessageConstants.LMS_TAGGING_FAILED_ON_LMW,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async processDlqData(data: IMotorLeadDoc) {
        try {
            const deadLetterData: IMotorDeadLetterLeadDoc = {
                itms_ticket_id: data?.itms_ticket_id,
                data,
                status: 0,
            };
            await this.motorDeadLetterRepo.create(deadLetterData);
            return Promise.resolve(true);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processLeadPush(data: IMotorLeadDoc) {
        try {
            switch (data.stage) {
                case 0: {
                    console.log(" Executing inital Stage : 0");
                    const initalResponse = await this.initialStage(data);
                }
                //fallthrough
                case 1: {
                    console.log("Executing master data stage : 1");
                    const masterServiceResp = await this.masterDataStage(data);
                }
                //fallthrough
                case 2: {
                    console.log("Executing LMW lead creation stage : 2");
                    const lmwResponse = await this.lmwLeadCreationStage(data);
                }
                //fallthrough
                case 3: {
                    console.log("Executing LMS lead creation stage : 3 ");
                    const lmsResponse = await this.lmsOrPosLeadCreationStage(data);
                }
                //fallthrough
                case 4: {
                    console.log("Executing LMS lead_id tagging stage : 4 ");
                    const lmwUpdateResponse = await this.lmwLeadUpdateStage(data);
                }
                //fallthrough
                case 5: {
                    console.log("Executing LMS lead_id tagging stage : 5 ");
                    const communicationData = await this.prepareAndPushDataforB2BCommunication(data);
                }
            }

            await this.pushInsurerOfflineLinkGenEvent(data);
            await this.motorPypParsingService.enqueueLead(data);
            return Promise.resolve({ status: true, message: "Lead Push successfull" });
        } catch (err) {
            if (err.code && err.message) {
                await this.updateLeadAndSaveError(data, err);
                return Promise.reject(err);
            }
            await this.updateLeadAndSaveError(
                data,
                ResponseFormatter.getFormattedError("MLS013", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async repushMotorLead(reqBody: MotorLeadRepushDto) {
        try {
            let motorLeadDbRecord: any;
            if (reqBody.id) {
                motorLeadDbRecord = await this.motorLeadRepository.findOne({
                    _id: reqBody.id,
                });
            } else if (reqBody.itms_ticket_id) {
                motorLeadDbRecord = await this.motorLeadRepository.findOne({
                    itms_ticket_id: reqBody.itms_ticket_id,
                });
            } else {
                throw ResponseFormatter.getFormattedError("MLS026", MessageConstants.NO_DATA_FOUND);
            }
            console.log("motorLeadDbRecord", motorLeadDbRecord);
            if (ValidationUtility.isEmpty(motorLeadDbRecord)) {
                // no data found
                throw ResponseFormatter.getFormattedError("MLS010", MessageConstants.NO_DATA_FOUND);
            }
            if ([Constants.LEAD_PUSH_STATUS.SUCCESS].includes(motorLeadDbRecord?.status?.toString())) {
                // success do not proceed, in progress already
                throw ResponseFormatter.getFormattedError("MLS011", MessageConstants.LEAD_SUCCESS);
            }
            motorLeadDbRecord.status = Constants.LEAD_PUSH_STATUS.IN_PROGRESS;

            const leadPushStatus = await this.processLeadPush(motorLeadDbRecord);
            await this.updateAllFailedLeadsStatus(motorLeadDbRecord);
            return Promise.resolve(leadPushStatus);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async getMaskedPolicyDocLink(leadData: IMotorLeadDoc) {
        const returnResponse = {
            maskedPolicyDocLink: "",
        };
        try {
            const maskedPolicyDbCondition = {
                config_name: Constants.DB_CONFIG_KEYS.LMS_MASKED_POLICY_DOC_MAPPING,
            };
            const [maskedPolicyConfig] = await this.configRepository.find(maskedPolicyDbCondition);
            const maskedPolicyConfigValue = maskedPolicyConfig?.config_value;
            const previousInsurerIdStr = String(leadData.previous_insurer_id);

            if (maskedPolicyConfigValue?.insurer_ids[previousInsurerIdStr]) {
                const signedUrlInputObj = this.getSignedUrlInputObject(leadData.policy_doc_link);
                const policyDocSignedUrl = await this.s3UtilityService.getSignedUrl(signedUrlInputObj);
                const { filePath, fileName } = await this.policyReaderAPI.getMaskedPolicyDocWithPost(
                    Constants.MODULE_NAMES.MOTOR_LEAD,
                    { policy_url: policyDocSignedUrl },
                    String(leadData.itms_ticket_id),
                );
                const s3Data = await this.s3UtilityService.uploadToS3(
                    {
                        key: `${Constants.POLICY_DOC_S3_PARENT_FOLDER}/maskedPolicies/${fileName}`,
                        bucketName: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLBucket,
                    },
                    filePath,
                );
                unlink(filePath).catch((err) => {
                    this.logger.error(" ~ MotorLeadService ~ getMaskedPolicyDoc ~ unliink : err:", err);
                });
                returnResponse.maskedPolicyDocLink = s3Data?.Location;
            }

            return Promise.resolve(returnResponse);
        } catch (error) {
            return Promise.resolve(returnResponse);
        }
    }

    private async getReportingManagerUUID(dealer_id: string, itms_ticket_id: number) {
        try {
            const dealerInfo = await this.channelPartnerAPIService.getDealerDetailsV3(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                { dealer_id: dealer_id, getAgentMapping: true },
                String(itms_ticket_id),
            );
            // Prefer the motor (product_id 1) team RM's UUID. If the partner has no motor mapping in
            // team_rm_mapping (e.g. only health/product_id 2 is mapped), fall back to the partner's own
            // iam_uuid so that a creatorIamId is still passed to LMW at the lead push stage.
            const teamData = dealerInfo?.team_rm_mapping?.find((rm: any) => rm.product_id === 1);
            const reportingManagerUUID = teamData?.reporting_manager_uuid || dealerInfo?.iam_uuid;
            if (reportingManagerUUID) {
                return Promise.resolve({
                    reportingManagerUUID,
                    mobile: dealerInfo.mobile,
                    gcd_code: dealerInfo.gcd_code,
                    email: dealerInfo.email,
                });
            }
            throw ResponseFormatter.getFormattedError("MLS015", "Could Not found reporting managers UUID");
        } catch (error) {
            this.logger.error(" ~ MotorLeadService ~ getReportingManagerUUID ~ err:", error);
        }
    }

    getSignedUrlInputObject(s3UrlUnsigned: string) {
        const url = new URL(s3UrlUnsigned);
        const bucket = url.host.split(".")[0];
        const path = url.pathname.substring(1);
        const signedUrlObj = {
            key: path,
            bucketName: bucket,
        };
        return signedUrlObj;
    }

    private async callMaskPolicyDocApi(policyDocSignedUrl: string, leadData: IMotorLeadDoc) {
        try {
            const encodedPolicyUrl = encodeURIComponent(policyDocSignedUrl);
            const filters = `?policy_url=${encodedPolicyUrl}`;
            const url =
                Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE.POLICY_DOC_MASKING.URL;
            // url += Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE.POLICY_DOC_MASKING.URL + filters;
            const queryParams = {
                // policy_url: encodedPolicyUrl,
                policy_url: policyDocSignedUrl,
            };
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE.POLICY_DOC_MASKING.API_NAME,
                leadId: String(leadData.itms_ticket_id),
                body: queryParams,
                url,
                responseType: "arraybuffer",
            };

            const maskedDocResponse = await this.thirdPartyUtility.get2(params);
            const pdfBuffer = Buffer.from(maskedDocResponse);

            return pdfBuffer;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS016", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async decryptUpdatedDetails(updatedResponse: any, ticketId: string) {
        try {
            const tempObj: any = {};

            if (updatedResponse.emailEncrypted) {
                tempObj.email = updatedResponse.emailEncrypted;
            }

            if (updatedResponse.mobileNumberEncrypted) {
                tempObj.mobile = updatedResponse.mobileNumberEncrypted;
            }

            // Only call the encryption service if there's data to decrypt
            if (Object.keys(tempObj).length > 0) {
                const decryptedVal = await this.encryptionService.getDecrypt(tempObj, ticketId);

                // Update only if the decrypted value exists
                if (decryptedVal?.email) {
                    updatedResponse.emailDecrypted = decryptedVal.email;
                }

                if (decryptedVal?.mobile) {
                    updatedResponse.mobileDecrypted = decryptedVal.mobile;
                }
            }

            return updatedResponse;
        } catch (err) {
            return updatedResponse;
        }
    }

    async prepareAndPushDataforB2BCommunication(leadData: IMotorLeadDoc) {
        try {
            if (leadData.status === Constants.LEAD_PUSH_STATUS.SUCCESS) {
                return true;
            }
            if (!leadData.eligibleForLMS) {
                const communicationData: ICommunicationB2BData = {
                    customer_name: leadData?.customer_name,
                    dealer_id: Number(leadData.dealer_id),
                    customer_email: leadData?.customer_email_decrypted,
                    previous_insurer_name: leadData?.previous_insurer_name,
                    itms_ticket_id: leadData.itms_ticket_id,
                    expiry_date: leadData.pyp_end_date ? moment(leadData.pyp_end_date).format("DD-MMM-YYYY") : "",
                };

                await this.commanB2BCommunicationsService.prepareAndPushDataToQueue(
                    communicationData,
                    Constants.PRODUCT_TYPE_MAPPING.motor,
                    Constants.COMMUNICATION_CONFIG_NAME.MOTOR,
                );
            }
            const updateLead = await this.motorLeadRepository.updateById(leadData._id, {
                status: Constants.LEAD_PUSH_STATUS.SUCCESS,
            });
            leadData.status = Constants.LEAD_PUSH_STATUS.SUCCESS;
            return true;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS018", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async getConfigValues(config_name: string) {
        try {
            const configCondition = {
                productType: Constants.PRODUCT_TYPE_MAPPING.motor,
                config_name,
            };
            const [configData] = await this.configRepository.find(configCondition);
            if (!ValidationUtility.isEmpty(configData) && configData?.config_value) {
                return Promise.resolve(configData);
            }
            return Promise.reject(ResponseFormatter.getFormattedError(" MLS024", MessageConstants.NO_CONFIG_FOUND));
        } catch (err) {
            this.logger.error("InsurerOfflineLinkAutoGeneration ~ getConfigValues ~ err:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS020", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async pushInsurerOfflineLinkGenEvent(leadData: IMotorLeadDoc) {
        try {
            const bitlyAutoGenConfig = await this.getConfigValues(Constants.DB_CONFIG_KEYS.BITLY_AUTO_GEN);
            const insurer_id = leadData.previous_insurer_id;

            let templateUrl = "";
            if (bitlyAutoGenConfig.config_value) {
                templateUrl =
                    bitlyAutoGenConfig.config_value[insurer_id]?.[leadData.vehicle_category]?.[
                        leadData?.prev_policy_type?.toLowerCase()
                    ];
            }

            if (!templateUrl) {
                return Promise.resolve(false);
            }
            const bitlyAutoGenObj: BitlyAutoGenConsumeData = {
                id: leadData._id,
                productType: Constants.PRODUCT_TYPE_MAPPING.motor,
                insurer_id: Number(insurer_id),
                itms_ticket_id: leadData.itms_ticket_id,
                prev_policy_number: leadData.prev_policy_number,
                policy_end_date: leadData?.pyp_end_date?.toString() || "",
                proposer_dob: "",
                reg_no: leadData.registration_number,
                templateUrl: templateUrl,
            };
            this.rabbitMqClient.producer(null, null, bitlyAutoGenObj, Constants.QUEUE_CONFIG.renewalBitlyLinkAutoGen);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("HealthLeadService ~ pushInsurerOfflineLinkGenEvent ~ err:", err);
            return Promise.resolve(false);
        }
    }

    private async getCentralVersionId(leadData: IMotorLeadDoc) {
        try {
            let versionId = leadData?.variant_id;
            const vehicleType = Number(Constants.vehicleCategoryMapping[leadData.vehicle_category.toLowerCase()]);
            const itmsTicketId = leadData?.itms_ticket_id;

            if (versionId && vehicleType == Number(Constants.vehicleCategoryMapping["car"])) {
                const versionIdApiResponse = await this.brokerageServiceAPIService.getCentralVersionId(
                    { versionId: versionId },
                    String(itmsTicketId),
                );

                if (
                    versionIdApiResponse.data?.parentVersionId &&
                    !Array.isArray(versionIdApiResponse.data.parentVersionId)
                ) {
                    versionId = versionIdApiResponse.data.parentVersionId;
                }
            }
            return versionId;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS025", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    private async getDecryptedMobileEmail(lead: IMotorLeadDoc, dealerInfo?: any) {
        try {
            let decryptedMobile: string = lead?.mobile_number;
            let decryptedEmail: string = lead?.customer_email;
            let dealerMobileDecrypted = "";
            let dealerEmailDecrypted = "";

            let decryptObj: any = {};
            // Add customer mobile and email to decrypt if encrypted
            if (lead?.mobile_number && !isMobilePhone(lead?.mobile_number)) {
                decryptObj.mobile = lead?.mobile_number;
            }
            if (lead?.customer_email && !isEmail(lead?.customer_email)) {
                decryptObj.email = lead?.customer_email;
            }
            // Add dealer mobile and email to decrypt if encrypted (batch decrypt with customer info)
            if (dealerInfo?.mobile) {
                if (!isMobilePhone(dealerInfo.mobile)) {
                    decryptObj.dealerMobile = dealerInfo.mobile;
                } else {
                    dealerMobileDecrypted = dealerInfo.mobile;
                }
            }
            if (dealerInfo?.email) {
                if (!isEmail(dealerInfo.email)) {
                    decryptObj.dealerEmail = dealerInfo.email;
                } else {
                    dealerEmailDecrypted = dealerInfo.email;
                }
            }

            // Batch decrypt all encrypted values in one API call
            if (Object.keys(decryptObj).length > 0) {
                decryptObj = await this.encryptionService.getDecrypt(decryptObj, String(lead?.itms_ticket_id));
                if (decryptObj?.mobile) {
                    decryptedMobile = decryptObj.mobile;
                }
                if (decryptObj?.email) {
                    decryptedEmail = decryptObj.email;
                }
                if (decryptObj?.dealerMobile) {
                    dealerMobileDecrypted = decryptObj.dealerMobile;
                }
                if (decryptObj?.dealerEmail) {
                    dealerEmailDecrypted = decryptObj.dealerEmail;
                }
            }

            // Update lead with decrypted values
            lead.mobile_number_decrypted = decryptedMobile ?? "";
            lead.customer_email_decrypted = decryptedEmail ?? "";

            // Compare dealer mobile and email with customer mobile and email
            if (dealerInfo) {
                if (
                    dealerMobileDecrypted &&
                    lead.mobile_number_decrypted &&
                    dealerMobileDecrypted === lead.mobile_number_decrypted
                ) {
                    lead.isDealerMobileSameAsProposer = true;
                }
                if (
                    dealerEmailDecrypted &&
                    lead.customer_email_decrypted &&
                    dealerEmailDecrypted === lead.customer_email_decrypted
                ) {
                    lead.isDealerEmailSameAsProposer = true;
                }
            }
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS021", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    private async markRenewalNoticeSuccess(itms_ticket_id: number) {
        try {
            await this.renewalNoticeRepository.updateMany(
                { policy_id: itms_ticket_id, cron_code: { $ne: Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT } },
                {
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                    cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW,
                },
            );
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error(" MotorLeadService ~ markRenewalNoticeSuccess ~ err:", err);
            return Promise.resolve(true);
        }
    }

    //move to common utility if available
    private partnerCase(source: string): boolean {
        return source.toLowerCase() === Constants.source.PARTNER.toLowerCase();
    }

    async getEncryptedEmail(emailToEncrypt: string, itms_ticket_id = "") {
        try {
            let encryptedEmail = "";

            if (emailToEncrypt && ValidationUtility.isEmail(emailToEncrypt)) {
                const encryptObj = { email: emailToEncrypt };

                const result: any = await this.encryptionService.getEncrypt(encryptObj, String(itms_ticket_id));

                if (result?.email) {
                    encryptedEmail = result.email;
                }
            }

            return encryptedEmail;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLS022", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    private async getPolicyDocParsedResponse(
        leadData: IMotorLeadDoc,
        sentToParserForNcb: boolean,
        sentToParserForEmail: boolean,
    ): Promise<{
        email: string;
        mobile: string;
        parsedNcb: number | null;
    }> {
        const response = {
            email: "",
            mobile: "",
            parsedNcb: null,
        };

        try {
            // If no policy document, only process email if needed
            if (!leadData?.policy_doc_link) {
                if (sentToParserForEmail) {
                    response.email = await this.getEncryptedEmail(
                        Constants.DEFAULT_EMAIL,
                        String(leadData?.itms_ticket_id),
                    );
                }
                return response;
            }

            const policyDocSignedUrl = await this.s3UtilityService.getSignedUrl(leadData.policy_doc_link);
            const parserResponse = await this.policyReaderAPI.parsePolicyDocument(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                { policy_url: policyDocSignedUrl, enable_autodb_tp: 0, source: Constants.subSource.RENEWALS },
                String(leadData.itms_ticket_id),
            );

            if (sentToParserForNcb && parserResponse?.data?.ncb_percent) {
                const ncbMatch = String(parserResponse.data.ncb_percent).match(/\d+/);
                const ncbValue = ncbMatch ? Number(ncbMatch[0]) : NaN;
                response.parsedNcb = !isNaN(ncbValue) ? ncbValue : null;
            }

            if (sentToParserForEmail) {
                const parsedEmail = parserResponse?.data?.email;
                const emailToEncrypt = this.isValidEmail(parsedEmail) ? parsedEmail : Constants.DEFAULT_EMAIL;

                response.email = await this.getEncryptedEmail(emailToEncrypt, String(leadData?.itms_ticket_id));
            }

            return response;
        } catch (error) {
            this.logger.error(`Error processing policy document for ticket ${leadData?.itms_ticket_id}:`, error);
            return response;
        }
    }

    private isValidEmail(email: string): boolean {
        return email && !ValidationUtility.isMaskedEmail(email) && ValidationUtility.isEmail(email);
    }

    private async publishPolicyDocumentSyncEvent(lead: IMotorLeadDoc) {
        if (!lead?.policy_doc_link || lead.policy_doc_link.includes("amazonaws.com")) {
            return;
        }

        await this.rabbitMqClient.producer(
            Constants.QUEUE_CONFIG.policyDocumentSyncExchange,
            Constants.QUEUE_CONFIG.policyDocumentSyncRoutingKey,
            {
                lob: Constants.PRODUCT_TYPE_MAPPING.motor,
                lmw_mongo_id: lead.lmw_mongo_id,
                itms_ticket_id: lead.itms_ticket_id,
                doc_id: lead.policy_doc_link,
                eligibleForLMS: lead.eligibleForLMS,
                previous_insurer_id: lead.previous_insurer_id,
            },
        );
    }
}
