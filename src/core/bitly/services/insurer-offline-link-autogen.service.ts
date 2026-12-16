import moment from "moment-timezone";
import { Inject, Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ILeadData } from "../interfaces/bitly-autogen.interface";
import { BitlyAutoGenConsumeData } from "../dto/bitly-autogen.dto";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { BitlyRepository } from "../repositories/bitly.repository";
import { BitlyService } from "./bitly.service";
import { BitlyHealthService } from "./bitly.health.service";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import SlackNotify from "src/core/common/services/slackNotify.service";

@Injectable()
export class InsurerOfflineLinkAutoGeneration {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly bitlyRepository: BitlyRepository,
        private readonly bitlyMotorService: BitlyService,
        private readonly bitlyHealthService: BitlyHealthService,
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly slackNotifyService: SlackNotify,
    ) {}

    async processConsumerData(leadData: BitlyAutoGenConsumeData) {
        try {
            console.log(" process consume data", leadData);
            const insurerOfflineLink = await this.generateAndValidateInsurerOfflineLink(
                leadData.insurer_id,
                leadData.productType,
                leadData,
            );
            const bitlyDoc = await this.createEntryInBitlyDb(leadData, insurerOfflineLink);
            // call itms and lmw api's basis of product type
            if (leadData.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                await this.bitlyHealthService.lmwItmsProcessing(
                    bitlyDoc,
                    leadData.itms_ticket_id,
                    leadData.prev_policy_number,
                    "Base",
                );
            } else {
                await this.bitlyMotorService.processing(bitlyDoc, leadData.itms_ticket_id);
            }
            // update health or motor leads with bitlyUrl
            await this.updateLeadCollectionWithLink(leadData, insurerOfflineLink);
            return Promise.resolve({
                status: true,
            });
        } catch (err) {
            this.logger.error("InsurerOfflineLinkAutoGeneration ~ processConsumerData ~ err:", err);
            this.slackNotifyService.sendSlackNotification({
                text: `Bitly AutoGeneration failed for lead - ${leadData.productType} : ${leadData.itms_ticket_id} : Error ${err.message}`,
            });
            this.markAutoGenFailure(leadData, err?.message);
            return Promise.resolve({
                status: false,
            });
        }
    }

    async generateAndValidateInsurerOfflineLink(
        insurer_id: number,
        productType: string,
        leadData: BitlyAutoGenConsumeData,
    ) {
        try {
            let offlineInsurerLink = "";
            const bitlyConfigTemplate = leadData.templateUrl;
            if (productType === "health") {
                const leadInfo = {
                    policy_number: leadData.prev_policy_number,
                    expiry_date: leadData.policy_end_date
                        ? moment(leadData.policy_end_date, "YYYY-MM-DD").format("YYYY-MM-DD")
                        : "",
                    proposer_dob: leadData.proposer_dob
                        ? moment(leadData.proposer_dob, "YYYY-MM-DD").format("YYYY-MM-DD")
                        : "",
                };
                switch (insurer_id) {
                    case 2: {
                        // Reliance
                        if (!leadInfo.expiry_date) {
                            throw ResponseFormatter.getFormattedError(
                                "IOLG005",
                                MessageConstants.INSURER_OFFLINE_LINK_GEN.POLICY_END_DATE_MISSING,
                            );
                        }
                        leadInfo.expiry_date = moment(leadInfo.expiry_date).format("DD/MM/YYYY");
                        break;
                    }
                    case 10: {
                        // Bajaj
                        if (!leadInfo.proposer_dob) {
                            throw ResponseFormatter.getFormattedError(
                                "IOLG006",
                                MessageConstants.INSURER_OFFLINE_LINK_GEN.PROPOSER_DOB_MISSING,
                            );
                        }
                        leadInfo.proposer_dob = moment(leadInfo.proposer_dob).format("DD-MMM-YYYY");
                        break;
                    }
                    case 6: {
                        // Royal Sundaram
                        if (!leadInfo.expiry_date) {
                            throw ResponseFormatter.getFormattedError(
                                "IOLG007",
                                MessageConstants.INSURER_OFFLINE_LINK_GEN.POLICY_END_DATE_MISSING,
                            );
                        }
                        leadInfo.expiry_date = moment(leadInfo.expiry_date).format("DD/MM/YYYY");
                        break;
                    }
                    default:
                        break;
                }
                offlineInsurerLink = this.prepareOfflineLink(bitlyConfigTemplate, leadInfo);
            } else if (productType === "motor") {
                const leadInfo = {
                    policy_number: leadData.prev_policy_number ? leadData.prev_policy_number.replace(/\s+/g, "") : "",
                    expiry_date: leadData.policy_end_date
                        ? moment(leadData.policy_end_date, "YYYY-MM-DD").format("YYYY-MM-DD")
                        : "",
                    reg_no: leadData.reg_no,
                };
                switch (insurer_id) {
                    case 6: // Royal Sundaram
                        if (!leadInfo.expiry_date) {
                            throw ResponseFormatter.getFormattedError(
                                "IOLG008",
                                MessageConstants.INSURER_OFFLINE_LINK_GEN.POLICY_END_DATE_MISSING,
                            );
                        }
                        leadInfo.expiry_date = moment(leadInfo.expiry_date).format("DD/MM/YYYY");
                        break;
                    default:
                        break;
                }
                offlineInsurerLink = this.prepareOfflineLink(bitlyConfigTemplate, leadInfo);
            }
            console.log("\n generateInsurerOfflineLink ~ offlineInsurerLink: \n", offlineInsurerLink);
            this.logger.debug(
                "InsurerOfflineLinkAutoGeneration ~ generateAndValidateInsurerOfflineLink ~ offlineInsurerLink:",
                { offlineInsurerLink },
            );
            return offlineInsurerLink;
        } catch (err) {
            this.logger.error("InsurerOfflineLinkAutoGeneration ~ generateAndValidateInsurerOfflineLink ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IOLG003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareOfflineLink(template: string, leadInfo: any) {
        return template.replace(/{(\w+)}/g, (match, key) => leadInfo[key] || match);
    }

    private async createEntryInBitlyDb(leadData: BitlyAutoGenConsumeData, insurerOfflineLink: string) {
        try {
            const bitlyDoc = {
                itms_ticket_id: leadData.itms_ticket_id,
                policy_number: leadData.prev_policy_number,
                bitly_url: insurerOfflineLink,
                lob: leadData.productType,
                status: Constants.BITLY_CONFIG.BITLY_STATUS_CODE.IN_PROCESS,
                retry: 0,
                doc_id: "auto_generated",
            };
            const bitlyInsertResp = await this.bitlyRepository.insertOneRecord(bitlyDoc);
            console.log("InsurerOfflineLinkAutoGeneration ~ createEntryInBitlyDb ~ bitlyInsertResp:", bitlyInsertResp);
            return Promise.resolve(bitlyInsertResp);
        } catch (err) {
            this.logger.error("InsurerOfflineLinkAutoGeneration ~ createEntryInBitlyDb ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IOLG004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async updateLeadCollectionWithLink(leadData: BitlyAutoGenConsumeData, insurerOfflineLink: string) {
        try {
            if (leadData.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                await this.healthLeadRepository.updateById(leadData.id, { insurerOfflineLink });
            } else {
                await this.motorLeadRepository.updateById(leadData.id, { insurerOfflineLink });
            }
        } catch (err) {
            this.logger.error("InsurerOfflineLinkAutoGeneration ~ updateLeadCollectionWithLink ~ err:", err);
            return Promise.reject(err);
        }
    }

    public async markAutoGenFailure(leadData: BitlyAutoGenConsumeData, errorMessage: string) {
        try {
            const autogenFailureMarkCondition = {
                "bitly_status.auto_generated.failure_reason": errorMessage || "AutoGenaration Failed",
                "bitly_status.auto_generated.status": 3,
            };
            if (leadData?.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                await this.motorLeadRepository.updateById(leadData?.id, autogenFailureMarkCondition);
            } else if (leadData?.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                await this.healthLeadRepository.updateById(leadData?.id, autogenFailureMarkCondition);
            }
            return true;
        } catch (err) {
            this.logger.error("Error in marking AutoGen Failure: ", err);
            return true;
        }
    }
}
