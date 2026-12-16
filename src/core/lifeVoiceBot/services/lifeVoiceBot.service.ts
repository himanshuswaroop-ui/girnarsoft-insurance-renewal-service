import { Inject, Injectable } from "@nestjs/common";
import { InjectConnection } from "@nestjs/typeorm";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import moment = require("moment");
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "src/core/common/services/whatsAppCommunication.service";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { Connection } from "typeorm";
import { Logger } from "winston";
import { ILifeVoiceBotOutboundPayload } from "../interfaces/lifeVoiceBot.interface";
import { LifeVoiceBotRepository } from "../repositories/lifeVoiceBot.repository";
import { LifeVoiceBotDocument } from "../schema/lifeVoiceBot.schema";

type LifeVoiceBotDbDocument = LifeVoiceBotDocument & Record<string, any>;

@Injectable()
export class LifeVoiceBotService {
    private readonly voiceBotConfig = Constants.THIRD_PARTY_SERVICE_URL.LIFE_VOICE_BOT;

    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        @InjectConnection() private readonly itmsConnection: Connection,
        private readonly lifeVoiceBotRepository: LifeVoiceBotRepository,
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLogService: ThirdPartyApiLogService,
        private readonly encryptionService: EncryptionService,
        private readonly communicationService: CommunicationAPIService,
        private readonly whatsAppCommunicationService: WhatsAppCommunicationService,
        private readonly utmTrackerService: UTMTrackerService,
        private readonly configRepository: ConfigRepository,
    ) {}

    async pushVbLeads(limitNum?: number) {
        const docs = await this.getPendingDocs(limitNum);
        if (!docs?.length) {
            return Promise.resolve({ message: MessageConstants.NO_DATA_FOUND, processed: 0, success: 0, failed: 0 });
        }

        this.logger.info("LifeVoiceBotService ~ pushVbLeads ~ docs picked", {
            count: docs.length,
            ids: docs.map((doc) => doc._id?.toString()),
            itms_ticket_ids: docs.map((doc) => doc.itms_ticket_id),
        });

        await this.markAsInProgress(docs.map((doc) => doc._id));

        const responseData = [];
        let successCount = 0;
        let failedCount = 0;

        for (const doc of docs) {
            const result = await this.processDocument(doc);
            responseData.push(result);

            if (result.success) {
                successCount++;
            } else {
                failedCount++;
            }
        }

        return Promise.resolve({
            status: 200,
            message: "Life voicebot lead push complete",
            processed: docs.length,
            success: successCount,
            failed: failedCount,
            responseData,
        });
    }

    async checkPtdMovement(uniqId: string) {
        try {
            const failureResponse = {
                statusCode: 200,
                status: false,
                message: "Stop Call",
            };
            const lifeVoiceBotDoc = await this.lifeVoiceBotRepository.findById(uniqId);
            if (!lifeVoiceBotDoc) {
                return Promise.resolve(failureResponse);
            }

            if (lifeVoiceBotDoc.status === Constants.LIFE_VOICE_BOT_STATUS.CLOSED) {
                return Promise.resolve(failureResponse);
            }

            const ticketId = Number(lifeVoiceBotDoc.itms_ticket_id);
            const docPtd = lifeVoiceBotDoc.payment_till_date;

            if (!ticketId || !docPtd) {
                return Promise.resolve(failureResponse);
            }

            const currentCycleData = await this.getCurrentCycleData(ticketId);
            if (!currentCycleData) {
                return Promise.resolve(failureResponse);
            }

            if (this.hasPtdMoved(docPtd, currentCycleData.payment_till_date)) {
                await this.markDocStatus(lifeVoiceBotDoc, Constants.LIFE_VOICE_BOT_STATUS.CLOSED, {
                    closed_reason: "PTD_MOVED",
                    closed_at: new Date(),
                });
                return Promise.resolve(failureResponse);
            }

            if (
                this.hasSuspenseExceededCollectedAmount(
                    currentCycleData.suspense_amount,
                    lifeVoiceBotDoc.collected_amount,
                )
            ) {
                await this.markDocStatus(lifeVoiceBotDoc, Constants.LIFE_VOICE_BOT_STATUS.CLOSED, {
                    closed_reason: "SUSPENSE_AMOUNT_GREATER_THAN_PREMIUM_RECEIVED",
                    closed_at: new Date(),
                });
                return Promise.resolve(failureResponse);
            }

            const response = {
                statusCode: 200,
                status: true,
                message: "Initiate Call",
            };
            return Promise.resolve(response);
        } catch (error) {
            this.logger.error("LifeVoiceBotService ~ checkPtdMovement ~ failed", {
                uniqId,
                error: JSON.stringify(error),
            });
            return Promise.resolve({
                statusCode: 500,
                status: false,
                message: "Internal Server Error",
            });
        }
    }

    async sendPaymentLink(uniqId: string) {
        try {
            if (!uniqId) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("LVBS001", MessageConstants.BAD_REQUEST, "uniq_id is required"),
                );
            }

            const lifeVoiceBotDoc = await this.lifeVoiceBotRepository.findById(uniqId);
            if (!lifeVoiceBotDoc) {
                return Promise.resolve({
                    status: 404,
                    message: MessageConstants.NO_DATA_FOUND,
                    id: uniqId,
                });
            }

            await this.sendEmailCommunication(lifeVoiceBotDoc);
            await this.sendWhatsappCommunication(lifeVoiceBotDoc);

            return Promise.resolve({
                status: 200,
                message: "Payment link communication sent successfully for uniq_id: " + uniqId,
            });
        } catch (error) {
            const errorMessage = error?.message || JSON.stringify(error);
            this.logger.error("LifeVoiceBotService ~ sendPaymentLink ~ failed", {
                uniqId,
                error: errorMessage,
            });

            if (error?.code && error?.message) {
                return Promise.reject(error);
            }

            return Promise.reject(
                ResponseFormatter.getFormattedError("LVBS002", MessageConstants.INTERNAL_ERROR, errorMessage),
            );
        }
    }

    private async sendEmailCommunication(lifeVoiceBotDoc: LifeVoiceBotDbDocument) {
        const uniqId = lifeVoiceBotDoc._id.toString();
        try {
            const customerEmail = this.getCustomerEmail(lifeVoiceBotDoc);
            if (!customerEmail) {
                return Promise.resolve({
                    status: 400,
                    message: "Customer email not found",
                    id: uniqId,
                });
            }

            const paymentLink = await this.generatePaymentLink(lifeVoiceBotDoc);
            const templateVariables = this.buildPaymentLinkTemplateVariables(lifeVoiceBotDoc, paymentLink);

            const emailCommData: IEmailCommunicationInterface = {
                template_name: "LIFE_RENEWAL_INS",
                template_variable: JSON.stringify(templateVariables),
                to: JSON.stringify({
                    [customerEmail]: lifeVoiceBotDoc.customer_name || "",
                }),
                reference_type: "life_insurance",
                reference_id: String(lifeVoiceBotDoc.itms_ticket_id || uniqId),
            };

            const response = await this.communicationService.sendEmailCommunication(
                Constants.MODULE_NAMES.LIFE_VOICE_BOT,
                { data: emailCommData },
                String(lifeVoiceBotDoc.itms_ticket_id || uniqId),
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                this.logger.info("LifeVoiceBotService ~ sendEmailCommunication ~ Email sent successfully", {
                    uniqId,
                    itms_ticket_id: lifeVoiceBotDoc.itms_ticket_id,
                });

                return Promise.resolve(true);
            }

            throw new Error(`Email sending failed: ${JSON.stringify(response)}`);
        } catch (error) {
            const errorMessage = error?.message || JSON.stringify(error);
            this.logger.error("LifeVoiceBotService ~ sendEmailCommunication ~ failed", {
                uniqId,
                error: errorMessage,
            });

            if (error?.code && error?.message) {
                return Promise.reject(error);
            }

            return Promise.reject(
                ResponseFormatter.getFormattedError("LVBS002", MessageConstants.INTERNAL_ERROR, errorMessage),
            );
        }
    }

    private async sendWhatsappCommunication(lifeVoiceBotDoc: LifeVoiceBotDbDocument) {
        const uniqId = lifeVoiceBotDoc._id.toString();
        try {
            const customerMobile = await this.getCustomerMobile(lifeVoiceBotDoc);
            if (!customerMobile) {
                return Promise.resolve({
                    status: 400,
                    message: "Customer mobile not found",
                    id: uniqId,
                });
            }

            const paymentLink = await this.generatePaymentLink(lifeVoiceBotDoc, "whatsapp");
            const templateVariables = this.buildWhatsappPaymentLinkTemplateVariables(lifeVoiceBotDoc, paymentLink);

            const whatsappCommData = {
                data: {
                    to: customerMobile,
                    template_name: Constants.LIFE_RENEWALS_VOICE_BOT_PAYMENT_LINK,
                    data_attributes: templateVariables,
                },
            };

            const response = await this.whatsAppCommunicationService.sendWhatsAppCommunication(
                Constants.MODULE_NAMES.LIFE_VOICE_BOT,
                whatsappCommData,
                String(lifeVoiceBotDoc.itms_ticket_id || uniqId),
            );

            if (response?.whatsapp_status?.SUCCESS_IDS?.length > 0) {
                this.logger.info("LifeVoiceBotService ~ sendWhatsappCommunication ~ WhatsApp sent successfully", {
                    uniqId,
                    itms_ticket_id: lifeVoiceBotDoc.itms_ticket_id,
                });

                return Promise.resolve(true);
            }

            throw new Error(`WhatsApp sending failed: ${JSON.stringify(response)}`);
        } catch (error) {
            const errorMessage = error?.message || JSON.stringify(error);
            this.logger.error("LifeVoiceBotService ~ sendWhatsappCommunication ~ failed", {
                uniqId,
                error: errorMessage,
            });

            if (error?.code && error?.message) {
                return Promise.reject(error);
            }

            return Promise.reject(
                ResponseFormatter.getFormattedError("LVBS002", MessageConstants.INTERNAL_ERROR, errorMessage),
            );
        }
    }

    public async skipCall(limitNum: number) {
        try {
            const docs = await this.getSkipCallDocs(limitNum);
            if (!docs?.length) {
                return Promise.resolve({
                    message: MessageConstants.NO_DATA_FOUND,
                    processed: 0,
                    success: 0,
                    failed: 0,
                });
            }

            let successCount = 0;
            let failedCount = 0;

            for (const doc of docs) {
                try {
                    const voiceBotResponse = await this.callSkipPendingCallApi(doc);
                    console.log("Skip pending call API response:", voiceBotResponse);

                    if (voiceBotResponse?.success) {
                        await this.markDocStatus(doc, Constants.LIFE_VOICE_BOT_STATUS.CLOSED, {
                            closed_reason: "PTD_GRACE_REACHED",
                            closed_at: new Date(),
                        });
                        successCount++;
                    } else if (/no pending calls found/i.test(voiceBotResponse?.detail || "")) {
                        await this.markDocStatus(doc, Constants.LIFE_VOICE_BOT_STATUS.CLOSED, {
                            closed_reason: "NO_PENDING_CALLS_FOUND",
                            closed_at: new Date(),
                        });
                        successCount++;
                    } else {
                        await this.markDocStatus(doc, Constants.LIFE_VOICE_BOT_STATUS.FAILED);
                        failedCount++;
                    }
                } catch (error) {
                    console.log("error is : ", error);
                    await this.markDocStatus(doc, Constants.LIFE_VOICE_BOT_STATUS.FAILED);
                    failedCount++;
                    const errorMessage = error?.message || JSON.stringify(error);

                    this.logger.error("LifeVoiceBotService ~ skipCall ~ failed", {
                        id: doc._id?.toString(),
                        error: errorMessage,
                    });
                }
            }

            return Promise.resolve({
                status: 200,
                message: "Life voicebot skip call complete",
                processed: docs.length,
                success: successCount,
                failed: failedCount,
            });
        } catch (error) {
            this.logger.error("LifeVoiceBotService ~ skipCall ~ failed", {
                error: JSON.stringify(error),
            });
            return Promise.resolve({
                status: 500,
                message: "Internal Server Error",
            });
        }
    }

    private async getPendingDocs(limitNum?: number): Promise<LifeVoiceBotDbDocument[]> {
        const limit = limitNum ? Number(limitNum) : Constants.LIFE_VOICE_BOT_DEFAULT_LIMIT;
        const docs = await this.lifeVoiceBotRepository.find(
            { status: Constants.LIFE_VOICE_BOT_STATUS.NEW },
            {},
            { limit, sortOptions: { _id: 1 } },
        );
        return Promise.resolve(docs || []);
    }

    private async getSkipCallDocs(limitNum?: number): Promise<LifeVoiceBotDbDocument[]> {
        const limit = limitNum && limitNum > 0 ? limitNum : Constants.LIFE_VOICE_BOT_DEFAULT_LIMIT;
        const ptdGraceCutoffDate = moment().subtract(15, "days").format("YYYY-MM-DD");

        const docs = await this.lifeVoiceBotRepository.find(
            {
                status: Constants.LIFE_VOICE_BOT_STATUS.SUCCESS,
                payment_till_date: { $lt: ptdGraceCutoffDate },
            },
            {},
            { limit, sortOptions: { payment_till_date: 1 } },
        );
        return Promise.resolve(docs || []);
    }

    private async processDocument(doc: LifeVoiceBotDbDocument) {
        try {
            const payload: ILifeVoiceBotOutboundPayload = this.buildOutboundPayload(doc);
            const voiceBotResponse = await this.callVoiceBotApi(payload, doc);

            let isSuccessResponse;
            if (voiceBotResponse?.success) {
                const successUpdateData = voiceBotResponse?.call_id ? { call_id: voiceBotResponse.call_id } : {};
                await this.markDocStatus(doc, Constants.LIFE_VOICE_BOT_STATUS.SUCCESS, successUpdateData);
                isSuccessResponse = true;
            } else {
                await this.markDocStatus(doc, Constants.LIFE_VOICE_BOT_STATUS.FAILED);
                isSuccessResponse = false;
            }

            return {
                success: isSuccessResponse,
                id: doc._id.toString(),
                itms_ticket_id: doc.itms_ticket_id,
            };
        } catch (error) {
            this.logger.error("LifeVoiceBotService ~ processDocument ~ failed", {
                id: doc._id?.toString(),
                itms_ticket_id: doc.itms_ticket_id,
            });

            await this.markDocStatus(doc, Constants.LIFE_VOICE_BOT_STATUS.FAILED);

            return {
                success: false,
                id: doc._id.toString(),
                itms_ticket_id: doc.itms_ticket_id,
            };
        }
    }

    private buildOutboundPayload(doc: LifeVoiceBotDbDocument): ILifeVoiceBotOutboundPayload {
        const uniqueId = doc._id.toString();

        return {
            phone_number: doc.mobile_encrypted,
            agent_id: Constants.LIFE_VOICE_BOT_CONFIG.AGENT_ID,
            organisation_id: Constants.LIFE_VOICE_BOT_CONFIG.ORGANISATION_ID,
            campaign_id: doc.premium_frequency?.toLowerCase() === "monthly" ? Constants.LIFE_VOICE_BOT_CONFIG.MONTHLY_CAMPAIGN_ID : Constants.LIFE_VOICE_BOT_CONFIG.NON_MONTHLY_CAMPAIGN_ID,
            variables: {
                premium: doc.collected_amount || "",
                policy_number: doc.policy_number || "",
                customer_name: doc.customer_name || "",
                policy_start_date: doc.policy_start_date || "",
                policy_end_date: doc.policy_end_date || "",
                payment_term_years: String(doc.premium_payment_term) || "",
                payment_end_date: this.getPaymentEndDate(doc),
                policy_type: doc.plan_type || "",
                insurer_name: doc.insurer_name || "",
                insurer_plan_name: doc.plan_name || "",
                frequency: doc.premium_frequency || "",
                mis_ptd: doc.payment_till_date || "",
                sum_insured: doc.sum_assured || "",
                ITMS_ID: String(doc.itms_ticket_id) || "",
                enach: String(doc.ecs_status) || "",
                policy_status: doc.policy_status || "",
                t_date: doc.payment_till_date ? moment(doc.payment_till_date).add(15, "days").format("YYYY-MM-DD") : "",
            },
            skipBusinessHours: Constants.LIFE_VOICE_BOT_CONFIG.SKIP_BUSINESS_HOURS,
            delayInMinutes: Constants.LIFE_VOICE_BOT_CONFIG.DELAY_IN_MINUTES,
            uniqueIdentifier: uniqueId,
            priority: true,
        };
    }

    private async callVoiceBotApi(payload: ILifeVoiceBotOutboundPayload, doc: LifeVoiceBotDbDocument) {
        try {
            const requestParams: ThirdPartyPostDto = {
                apiName: Constants.THIRD_PARTY_SERVICE_URL.LIFE_VOICE_BOT.SERVICE.DIRECT_OUTBOUND_CALL.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.LIFE_VOICE_BOT.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.LIFE_VOICE_BOT.SERVICE.DIRECT_OUTBOUND_CALL.URL,
                headers: this.voiceBotConfig.HEADERS,
                body: payload,
                leadId: doc._id.toString(),
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                moduleName: Constants.MODULE_NAMES.LIFE_VOICE_BOT,
            };

            const voiceBotResponse = await this.thirdPartyUtility.post2(requestParams);
            return voiceBotResponse;
        } catch (error) {
            this.logger.error("LifeVoiceBotService ~ callVoiceBotApi ~ failed", {
                id: doc._id?.toString(),
                itms_ticket_id: doc.itms_ticket_id,
                error: JSON.stringify(error),
            });
            throw error;
        }
    }

    private async callSkipPendingCallApi(doc: LifeVoiceBotDbDocument) {
        const requestParams: ThirdPartyPostDto = {
            apiName: this.voiceBotConfig.SERVICE.SKIP_PENDING_CALL.API_NAME,
            url: this.voiceBotConfig.BASE_URL + this.voiceBotConfig.SERVICE.SKIP_PENDING_CALL.URL,
            headers: this.getSkipPendingCallHeaders(),
            body: {
                uniqueIdentifier: doc._id.toString(),
                organisation_id: Constants.LIFE_VOICE_BOT_CONFIG.ORGANISATION_ID,
            },
            leadId: doc._id.toString(),
            thirdPartyApiLogService: this.thirdPartyApiLogService,
            moduleName: Constants.MODULE_NAMES.LIFE_VOICE_BOT,
        };

        return await this.thirdPartyUtility.post2(requestParams);
    }

    private getSkipPendingCallHeaders() {
        const headers = { ...this.voiceBotConfig.HEADERS };
        const authorization = headers.Authorization || "";
        headers.Authorization = authorization.startsWith("Bearer ") ? authorization : `Bearer ${authorization}`;

        return headers;
    }

    private getPaymentEndDate(doc: LifeVoiceBotDbDocument): string {
        const paymentTermYears = doc.premium_payment_term;
        const policyStartDate = moment(doc.policy_start_date);

        if (paymentTermYears === null || !policyStartDate.isValid()) {
            return "";
        }

        return policyStartDate.add(paymentTermYears, "years").format("YYYY-MM-DD");
    }

    private getCustomerEmail(doc: LifeVoiceBotDbDocument): string {
        return typeof doc.email_encrypted === "string" ? doc.email_encrypted.trim() : "";
    }

    private async getCustomerMobile(doc: LifeVoiceBotDbDocument): Promise<string> {
        const mobile = this.normalizeCustomerMobile(doc.mobile_encrypted);
        if (!mobile || ValidationUtility.isMobile(mobile)) {
            return mobile;
        }

        const decryptedData = await this.encryptionService.getDecrypt(
            { mobile },
            String(doc.itms_ticket_id || doc._id),
        );
        const decryptedMobile = this.normalizeCustomerMobile(decryptedData?.mobile);
        return ValidationUtility.isMobile(decryptedMobile) ? decryptedMobile : "";
    }

    private normalizeCustomerMobile(mobile: any): string {
        if (typeof mobile !== "string") {
            return "";
        }

        const trimmedMobile = mobile.trim();
        if (ValidationUtility.isMobile(trimmedMobile)) {
            return trimmedMobile;
        }

        const mobileWithoutCountryCode = trimmedMobile.replace(/^91/, "");
        return ValidationUtility.isMobile(mobileWithoutCountryCode) ? mobileWithoutCountryCode : trimmedMobile;
    }

    private buildPaymentLinkTemplateVariables(doc: LifeVoiceBotDbDocument, paymentLink: string) {
        return {
            cust_name: doc.customer_name || "",
            insurer_name: doc.insurer_name || "",
            plan_name: doc.plan_name || "",
            amount: doc.collected_amount || "",
            exp_date: this.getPaymentLinkExpiryDate(doc),
            Payment_Link: paymentLink,
        };
    }

    private buildWhatsappPaymentLinkTemplateVariables(doc: LifeVoiceBotDbDocument, paymentLink: string) {
        return {
            cust_name: doc.customer_name || "",
            insurer_name: doc.insurer_name || "",
            insurer_plan_name: doc.plan_name || "",
            premium: doc.collected_amount || "",
            mis_ptd: doc.payment_till_date || doc.ptd || "",
            renew_link: paymentLink,
        };
    }

    private getPaymentLinkExpiryDate(doc: LifeVoiceBotDbDocument): string {
        const lastPaymentTillDate = doc.payment_till_date || doc.ptd;
        if (!lastPaymentTillDate) {
            return "";
        }

        const today = moment().startOf("day").format("YYYY-MM-DD");
        const assumedNextPaymentDate = this.calculateNextPaymentTillDate(
            String(lastPaymentTillDate),
            doc.premium_frequency,
            today,
        );
        const expiryDate = moment(assumedNextPaymentDate, "YYYY-MM-DD");

        return expiryDate.isValid() ? expiryDate.format("DD MMM YYYY") : "";
    }

    private async generatePaymentLink(doc: LifeVoiceBotDbDocument, utmMedium = "email"): Promise<string> {
        const basePaymentUrl = await this.getBasePaymentUrl(doc.insurer_id);
        if (!basePaymentUrl) {
            throw new Error("Base payment URL not found");
        }

        const ticketId = Number(doc.itms_ticket_id) || 0;
        const utmData = await this.utmTrackerService.generateUtmLink(
            basePaymentUrl,
            doc._id.toString(),
            ticketId,
            "life_voicebot",
            "voicebot",
            utmMedium,
        );

        this.logger.debug("LifeVoiceBotService ~ generatePaymentLink ~ Generated UTM link", {
            id: doc._id?.toString(),
            trackingId: utmData.trackingId,
            shortnedUrl: utmData.shortnedUrl,
        });

        return utmData.shortnedUrl || basePaymentUrl;
    }

    private calculateNextPaymentTillDate(lastPaymentTillDate: string, frequency: string, today: string): string {
        const lastPtdMoment = moment(lastPaymentTillDate).startOf("day");
        const nextPaymentDate = lastPtdMoment;
        const maxIterations = 100;
        let iterations = 0;

        while (iterations < maxIterations) {
            if (nextPaymentDate.isSameOrAfter(today, "day")) {
                return nextPaymentDate.format("YYYY-MM-DD");
            }

            this.advanceByFrequency(nextPaymentDate, frequency);
            iterations++;
        }

        return nextPaymentDate.format("YYYY-MM-DD");
    }

    private advanceByFrequency(momentObj, frequency: string) {
        const dayOfMonth = momentObj.date();
        const useEndOfMonth = dayOfMonth >= 30;

        switch (frequency) {
            case "Monthly":
                momentObj.add(1, "month");
                break;
            case "Quarterly":
                momentObj.add(3, "months");
                break;
            case "Half Yearly":
                momentObj.add(6, "months");
                break;
            case "Yearly":
                momentObj.add(1, "year");
                break;
            default:
                momentObj.add(1, "month");
        }

        return useEndOfMonth ? momentObj.endOf("month") : momentObj;
    }

    private async getBasePaymentUrl(insurerId: string | number): Promise<string> {
        const findCondition = {
            config_name: Constants.DB_CONFIG_KEYS.LIFE_INSURANCE_PAYMENT_URL,
        };
        const config = await this.configRepository.find(findCondition);
        if (config && config.length > 0 && config[0].config_value) {
            const insurerIdKey = String(insurerId);
            const paymentUrl = config[0].config_value[insurerIdKey];
            if (paymentUrl) {
                return paymentUrl;
            }
        }

        throw new Error(`Base payment URL not found for insurer_id: ${insurerId}`);
    }

    private async getCurrentCycleData(ticketId: number): Promise<{
        payment_till_date: Date | string;
        suspense_amount: string | null;
    } | null> {
        const query = `
            SELECT
                lpr.payment_till_date,
                lpr.suspense_amount
            FROM tbl_ins_life_tickets_payment_reminder lpr
            WHERE lpr.ticket_id = ?
            AND lpr.payment_till_date IS NOT NULL
            ORDER BY lpr.payment_till_date DESC 
            LIMIT 1
        `;

        const result = await this.itmsConnection.query(query, [ticketId]);
        if (!result?.length) {
            return null;
        }

        return {
            payment_till_date: result[0].payment_till_date,
            suspense_amount: result[0].suspense_amount,
        };
    }

    private hasSuspenseExceededCollectedAmount(suspenseAmount: any, collectedAmount: any): boolean {
        const suspenseAmountNumber = this.toNumberOrNull(suspenseAmount);
        const collectedAmountNumber = this.toNumberOrNull(collectedAmount);

        if (suspenseAmountNumber === null || collectedAmountNumber === null) {
            return false;
        }

        return Math.abs(suspenseAmountNumber) >= collectedAmountNumber;
    }

    private hasPtdMoved(docPtd: any, currentPtd: any): boolean {
        const docPtdDate = moment(docPtd).startOf("day");
        const currentPtdDate = moment(currentPtd).startOf("day");

        if (!docPtdDate.isValid() || !currentPtdDate.isValid()) {
            return false;
        }

        return currentPtdDate.isAfter(docPtdDate);
    }

    private toNumberOrNull(value: any): number | null {
        if (value === undefined || value === null || value === "") {
            return null;
        }

        const numberValue = Number(value);
        return Number.isNaN(numberValue) ? null : numberValue;
    }

    private async markAsInProgress(docIds: string[]) {
        await this.lifeVoiceBotRepository.updateMany(
            { _id: { $in: docIds } },
            { $set: { status: Constants.LIFE_VOICE_BOT_STATUS.IN_PROGRESS } },
        );
    }

    private async markDocStatus(doc: LifeVoiceBotDbDocument, status: number, setData: Record<string, any> = {}) {
        const updateData: Record<string, any> = {
            $set: { status, ...setData },
        };

        await this.lifeVoiceBotRepository.update({ _id: doc._id }, updateData);
    }
}
