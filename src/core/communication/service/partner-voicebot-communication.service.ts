import { Injectable, Inject } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { RenewalNoticeCommunicationService } from "src/core/communication/service/renewal-notice-communication.service";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";
import { PaymentLinkPartnerMailReqDto, RenewalPartnerMailReqDto } from "../dto/partner-communication.dto";
import { IMotorLeadDoc } from "src/core/motorLead/interfaces/motorLead.interface";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { Constants } from "src/config/constants/constants";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { EncryptionService } from "src/core/common/services/encryption.service";

@Injectable()
export class PartnerVoicebotCommunicationService {
    // This service is used for partner email communication for voicebot specific cases like renewal notice and payment link
    constructor(
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly renewalNoticeCommunicationService: RenewalNoticeCommunicationService,
        private readonly cpsAPIService: ChannelPartnerAPIService,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly utmTrackerService: UTMTrackerService,
        private readonly motorLmwApiService: MotorLmwApiService,
        private readonly encryptionService: EncryptionService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async getPartnerRenewalNotice(queryData: RenewalPartnerMailReqDto) {
        try {
            const { condition } = this.getConditionForPartnerSpecificCases(queryData);

            this.logger.debug(" RenewalNoticeReportsService ~ getPartnerRenewalNotice ~ condition:", condition);
            const projection = {
                customer_name: 1,
                mobile_number_decrypted: 1,
                vehicle_category: 1,
                prev_policy_type: 1,
                registration_number: 1,
                pyp_start_date: 1,
                pyp_end_date: 1,
                renewal_doc_url: 1,
                lmw_mongo_id: 1,
            };
            const motorLead = await this.motorLeadRepository.find(condition, projection);
            if (!motorLead || motorLead.length === 0) {
                return Promise.reject(ResponseFormatter.getFormattedError("PVBC001", MessageConstants.NO_DATA_FOUND));
            }
            // get the dealer info from the cps api
            const dealerInfo = await this.cpsAPIService.getDealerDetailsV3(Constants.MODULE_NAMES.COMMUNICATION, {
                dealer_id: String(queryData.dealer_id),
            });
            // call decryption service to decrypt the email
            const decryptObj = await this.encryptionService.getDecrypt(
                { email: dealerInfo.email },
                String(queryData.dealer_id),
            );

            // update the email if decrypted
            if (decryptObj?.email) {
                dealerInfo.email = decryptObj.email;
            }

            await this.renewalNoticeCommunicationService.sendSpecificCaseRnMailToPartner(
                motorLead,
                queryData,
                dealerInfo,
            );

            return Promise.resolve({ status: 200, message: "Email sent successfully to partner." });
        } catch (err) {
            this.logger.error(" PartnerVoicebotCommunicationService ~ getPartnerRenewalNotice ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PVBC002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async sendPartnerRenewalPaymentLinks(queryData: PaymentLinkPartnerMailReqDto) {
        try {
            const { condition } = this.getConditionForPartnerSpecificCases(queryData);
            const projection = {
                customer_name: 1,
                mobile_number_decrypted: 1,
                registration_number: 1,
                lmw_mongo_id: 1,
                itms_ticket_id: 1,
                bitly_url: 1,
                insurerOfflineLink: 1,
            };
            const motorLead = await this.motorLeadRepository.find(condition, projection);

            if (!motorLead || motorLead.length === 0) {
                return Promise.reject(ResponseFormatter.getFormattedError("PVBC003", MessageConstants.NO_DATA_FOUND));
            }
            const [lmwDetails, dealerInfo] = await Promise.all([
                await this.motorLmwApiService.getAllLeadByParamData(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    { registration_number: motorLead[0].registration_number },
                    motorLead[0].lmw_mongo_id,
                ),
                await this.cpsAPIService.getDealerDetailsV3(Constants.MODULE_NAMES.COMMUNICATION, {
                    dealer_id: String(queryData.dealer_id),
                }),
            ]);
            // call decryption service to decrypt the email
            const decryptObj = await this.encryptionService.getDecrypt(
                { email: dealerInfo.email },
                String(queryData.dealer_id),
            );
            // update the email if decrypted
            if (decryptObj?.email) {
                dealerInfo.email = decryptObj.email;
            }

            await this.sendSpecificCasePaymentLinkToPartner(motorLead, queryData, dealerInfo, lmwDetails);
            return Promise.resolve({ status: 200, message: "Email sent successfully to partner." });
        } catch (err) {
            this.logger.error(" PartnerVoicebotCommunicationService ~ sendPartnerRenewalPaymentLinks ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PVBC004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private getConditionForPartnerSpecificCases(queryData: RenewalPartnerMailReqDto) {
        const { reg_no, policy_no, dealer_id } = queryData;
        const condition: any = {
            dealer_id: Number(dealer_id),
        };
        if (reg_no) {
            condition.registration_number = reg_no;
        } else if (policy_no) {
            condition.prev_policy_number = policy_no;
        } else {
            throw ResponseFormatter.getFormattedError("PVBC005", MessageConstants.BAD_REQUEST);
        }
        return { condition };
    }

    public async sendSpecificCasePaymentLinkToPartner(
        motorLeads: IMotorLeadDoc[],
        queryData: RenewalPartnerMailReqDto,
        dealerInfo: any,
        lmwDetails: any,
    ) {
        try {
            const templateData: ICommunicationConfig = await this.fetchTemplates(
                Constants.PRODUCT_TYPE_MAPPING.motor,
                Constants.COMMUNICATION_CONFIG_NAME.PARTNER_SPECIFIC_PAYMENT_VB_INS,
            );

            const subjectVarObj = {
                data: queryData.reg_no ?? queryData.policy_no ?? "",
            };
            const bitlyPaymentLink = lmwDetails[0].bitly_url;
            this.logger.debug(" PartnerVoicebotCommunicationService ~ bitlyPaymentLink:", { bitlyPaymentLink });
            if (ValidationUtility.isEmpty(bitlyPaymentLink)) {
                console.log(" here inside condition true");
                throw ResponseFormatter.getFormattedError("PVBC006", MessageConstants.PAYMENT_LINK_NOT_FOUND);
            }
            const shortendTrackingData = await this.utmTrackerService.generateUtmLink(
                bitlyPaymentLink,
                motorLeads[0].lmw_mongo_id,
                motorLeads[0].itms_ticket_id,
                Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_bitly_voicebot_rn,
                Constants.UTM_PARAM_CONFIG.utm_source.email,
                Constants.UTM_PARAM_CONFIG.utm_medium.voicebot,
            );
            const emailDataObj = {
                partner_name: dealerInfo.name,
                data: queryData.reg_no ?? queryData.policy_no ?? "",
                payment_link: shortendTrackingData.shortnedUrl,
            };
            await this.pushEmailCommunication(
                Constants.PRODUCT_TYPE_MAPPING.motor,
                templateData,
                emailDataObj,
                String(queryData.dealer_id),
                dealerInfo.email,
                subjectVarObj,
            );
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error(" PartnerVoicebotCommunicationService ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PVBC007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async fetchTemplates(productType: string, configName: string) {
        try {
            const conditionObj = {
                config_name: configName,
                product_type: productType,
                business_source: Constants.businessSource.B2B,
                status: 1,
            };
            const template = await this.communicationConfigRepository.findOne(conditionObj);
            if (!ValidationUtility.isEmpty(template)) {
                return Promise.resolve(template);
            }
            throw ResponseFormatter.getFormattedError("PVBC008", MessageConstants.NO_DATA_FOUND);
        } catch (err) {
            this.logger.error(" PartnerVoicebotCommunicationService ~ fetchTemplates ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("PVBC009", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    private async pushEmailCommunication(
        productType: string,
        templateConfig: ICommunicationConfig,
        emailDataObj: any,
        uniqId: string,
        sentTo: any,
        subjectObj?: any,
    ) {
        try {
            const emailCommData: IEmailCommunicationInterface = {
                template_name: templateConfig?.config_value.template_name,
                template_variable: JSON.stringify(emailDataObj),
                to: JSON.stringify({
                    [sentTo]: "",
                }),
                reference_type: productType,
                reference_id: uniqId.toString(),
            };
            if (!ValidationUtility.isEmpty(subjectObj)) {
                emailCommData.subject_variable = JSON.stringify(subjectObj);
            }
            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                { data: emailCommData },
                String(uniqId),
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                return Promise.resolve({ status: 200, message: "Partner Email sent successfully." });
            }
            throw ResponseFormatter.getFormattedError(
                "PVBC010",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error(" PartnerVoicebotCommunicationService ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PVBC011", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
