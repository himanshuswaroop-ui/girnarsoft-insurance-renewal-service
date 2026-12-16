import { Inject, Injectable } from "@nestjs/common";
import { Logger } from "winston";
import { Constants } from "src/config/constants/constants";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MessageConstants } from "src/config/constants/message.constants";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { HealthLeadDocument } from "src/core/healthLead/schema/healthLead.schema";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { MotorLeadDocument } from "src/core/motorLead/schema/motorLead.schema";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { RenewalNoticeDocument } from "../../renewalNotice/schema/renewalNoticeModule.schema";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { IMotorLeadDoc } from "src/core/motorLead/interfaces/motorLead.interface";
import { RenewalPartnerMailReqDto } from "../dto/partner-communication.dto";

@Injectable()
export class RenewalNoticeCommunicationService {
    // This service is used for sending renewal notice communication for b2b customer and partner email for specific cases
    constructor(
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly encryptionService: EncryptionService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    public async produceRenewalNoticeCommEvent(renewalNoticeData: RenewalNoticeDocument, productType: string) {
        try {
            let email = "";
            let configName = "";
            let leadData: any;
            // find leadData, assign email, and configName
            if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                leadData = await this.healthLeadRepository.findOne({
                    itms_ticket_id: renewalNoticeData.itms_ticket_id,
                });
                await this.healthLeadRepository.updateById(leadData._id, {
                    renewal_doc_url: renewalNoticeData.s3_url,
                });

                const decryptObj = {
                    email: leadData.proposer_details.email,
                };
                const decryptedVal = await this.encryptionService.getDecrypt(
                    decryptObj,
                    String(leadData.itms_ticket_id),
                );
                email = decryptedVal.email;
                configName = Constants.COMMUNICATION_CONFIG_NAME.HEALTH_B2B_RN;
            } else {
                leadData = await this.motorLeadRepository.findOne({ itms_ticket_id: renewalNoticeData.policy_id });
                email = leadData.customer_email_decrypted;
                configName = Constants.COMMUNICATION_CONFIG_NAME.MOTOR_B2B_RN;
                await this.motorLeadRepository.updateById(leadData._id, {
                    renewal_doc_url: renewalNoticeData.s3_url,
                });
            }
            if (leadData.lms_lead_id) {
                return Promise.resolve(true);
            }

            const templateData: ICommunicationConfig = await this.fetchTemplates(productType, configName);
            const communicationData =
                productType === Constants.PRODUCT_TYPE_MAPPING.health
                    ? this.prepareCommunicationDataHealth(renewalNoticeData, templateData, leadData)
                    : this.prepareCommunicationDataMotor(renewalNoticeData, templateData, leadData);

            await this.pushCommunication(productType, templateData, communicationData, renewalNoticeData._id, email);
            return Promise.resolve(true);
        } catch (err) {
            console.log("Error occurred ", err);
            this.logger.error("RenewalNoticeCommunicationProducerService ~ produceRenewalNoticeCommEvent ~ err:", err);
            return Promise.resolve(true);
        }
    }

    public async sendSpecificCaseRnMailToPartner(
        motorLeads: IMotorLeadDoc[],
        queryData: RenewalPartnerMailReqDto,
        dealerInfo: any,
    ) {
        try {
            const templateData: ICommunicationConfig = await this.fetchTemplates(
                Constants.PRODUCT_TYPE_MAPPING.motor,
                Constants.COMMUNICATION_CONFIG_NAME.PARTNER_SPECIFIC_RN_VB_INS,
            );
            const emailDataObj = {
                partner_name: dealerInfo.name,
                data: queryData.reg_no ?? queryData.policy_no ?? "",
                pos_link: Constants.POS_RENEWAL_URL,
            };
            const subjectVarObj = {
                data: queryData.reg_no ?? queryData.policy_no ?? "",
            };
            if (!motorLeads[0].renewal_doc_url) {
                throw ResponseFormatter.getFormattedError("RNCS007", MessageConstants.RENEWAL_NOTICE_NOT_FOUND);
            }
            const fileName = motorLeads[0].renewal_doc_url.split("/").pop();
            await this.pushCommunication(
                Constants.PRODUCT_TYPE_MAPPING.motor,
                templateData,
                emailDataObj,
                String(queryData.dealer_id),
                dealerInfo.email,
                subjectVarObj,
                `${Constants.RN_DOWNLOAD_LINK}${fileName}`,
            );
            return Promise.resolve(true);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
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
            throw ResponseFormatter.getFormattedError("RNCS004", MessageConstants.NO_DATA_FOUND);
        } catch (err) {
            this.logger.error("RenewalNoticeCommunicationProducerService ~ fetchTemplates ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("RNCS001", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    private async pushCommunication(
        productType: string,
        templateConfig: ICommunicationConfig,
        emailDataObj: any,
        uniqId: string,
        sentTo: any,
        subjectObj?: any,
        attachmentLink = "",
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
            if (attachmentLink) {
                emailCommData.attachment_path = JSON.stringify({ "RenewalNotice.pdf": attachmentLink });
                emailCommData.custom_attachment_name = true;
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
                "RNCS002",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("RenewalNoticeCommunicationProducerService ~ pushCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareCommunicationDataHealth(
        renewalNoticeData: RenewalNoticeDocument,
        templateData: ICommunicationConfig,
        leadData: HealthLeadDocument,
    ) {
        const dataObj = {};
        const templateConfigMap = templateData?.config_value?.template_variable_mapping;
        for (const key in templateConfigMap) {
            if (key === "RN_DOC_URL") {
                dataObj[key] =
                    Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.FRONT_END_BASE_URL +
                    "/getObjectURL?objKey=production/masterUpload/";
                if (renewalNoticeData.formatted_file_name) {
                    dataObj[key] = dataObj[key] + renewalNoticeData.formatted_file_name;
                } else {
                    dataObj[key] = dataObj[key] + renewalNoticeData.file_name;
                }
            } else if (key === "CUSTOMER_NAME") {
                dataObj[key] = leadData?.creationData?.health_first_name ?? "";
            } else if (Object.prototype.hasOwnProperty.call(templateConfigMap, key)) {
                const templateVal = templateConfigMap[key];
                dataObj[key] = leadData[templateVal] ?? renewalNoticeData[templateVal] ?? "";
            }
        }
        return dataObj;
    }

    private prepareCommunicationDataMotor(
        renewalNoticeData: RenewalNoticeDocument,
        templateData: ICommunicationConfig,
        leadData: MotorLeadDocument,
    ) {
        const dataObj = {};
        const templateConfigMap = templateData?.config_value?.template_variable_mapping;
        for (const key in templateConfigMap) {
            if (key === "RN_DOC_URL") {
                dataObj[key] =
                    Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.FRONT_END_BASE_URL +
                    "/getObjectURL?objKey=production/masterUpload/";
                if (renewalNoticeData.formatted_file_name) {
                    dataObj[key] = dataObj[key] + renewalNoticeData.formatted_file_name;
                } else {
                    dataObj[key] = dataObj[key] + renewalNoticeData.file_name;
                }
            } else if (Object.prototype.hasOwnProperty.call(templateConfigMap, key)) {
                const templateVal = templateConfigMap[key];
                dataObj[key] = leadData[templateVal] ?? renewalNoticeData[templateVal] ?? "";
            }
        }
        return dataObj;
    }
}
