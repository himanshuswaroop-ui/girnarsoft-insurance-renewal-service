import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { ILifeLeadLmwPayload } from "../interfaces/lifeLead.interface";
import { LifeLeadRepository } from "../repositories/lifeLead.repository";
import { LifeLeadDocument } from "../schema/lifeLead.schema";
import { ServiceError } from "src/decorators/service-error.decorator";
import moment from "moment-timezone";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { DSTAPIService } from "src/core/common/services/dstAPI.service";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { EncryptionService } from "src/core/common/services/encryption.service";
import SlackNotify from "src/core/common/services/slackNotify.service";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";

type LifeLeadDbDocument = LifeLeadDocument & Record<string, any>;

@Injectable()
export class LifeLeadLMWService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly lifeLeadRepository: LifeLeadRepository,
        private readonly motorLmwApiService: MotorLmwApiService,
        private readonly configRepository: ConfigRepository,
        private readonly channelPartnerAPIService: ChannelPartnerAPIService,
        private readonly dstAPIService: DSTAPIService,
        private readonly encryptionService: EncryptionService,
        private readonly slackNotifyService: SlackNotify,
        private readonly rabbitMqClient: RabbitMqClient,
    ) {}

    @ServiceError("LLS001", MessageConstants.LIFE_LEAD_PUSH_FAILED)
    async pushLifeLeadsToLMW(limitNum?: number) {
        const docs = await this.getPendingDocs(limitNum);
        if (!docs?.length) {
            return Promise.resolve({ message: MessageConstants.NO_DATA_FOUND, processed: 0, success: 0, failed: 0 });
        }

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
            message: "Life renewal lead push to LMW complete",
            processed: docs.length,
            success: successCount,
            failed: failedCount,
            responseData,
        });
    }

    private async processDocument(doc: LifeLeadDbDocument): Promise<Record<string, any>> {
        try {
            if (doc.is_rb && doc.is_dst) {
                const dstResponse = await this.sendLifeLeadToDst(doc);
                return {
                    success: dstResponse.status,
                    id: doc._id?.toString(),
                    ticket_id: doc.ticket_id,
                    dst_id: dstResponse.dst_id,
                };
            }
            const payload: ILifeLeadLmwPayload = await this.buildPayload(doc);

            const lmwResponse = await this.motorLmwApiService.addLifeRenewalLead(
                payload,
                String(doc.ticket_id || doc._id),
                Constants.MODULE_NAMES.LIFE_LEAD,
            );
            console.log("LMW Response for ticket_id", doc.ticket_id, ":", lmwResponse);
            const isExistingLead = lmwResponse?.data?.is_duplicate === true && Boolean(lmwResponse?.data?.lead_id);
            if (lmwResponse?.data?.success !== true && !isExistingLead) {
                throw new Error(JSON.stringify(lmwResponse?.data || lmwResponse));
            }

            const lmwMongoId = lmwResponse?.data?.lead_id || "";
            await this.markDocAsSuccess(doc, lmwMongoId);
            await this.publishPolicyDocumentSyncEvent(doc, lmwMongoId);
            return {
                success: true,
                id: doc._id?.toString(),
                ticket_id: doc.ticket_id,
                lmw_mongo_id: lmwMongoId,
            };
        } catch (error) {
            const errorMessage = this.extractErrorMessage(error);
            await this.markDocAsFailed(doc, errorMessage);

            return {
                success: false,
                id: doc._id?.toString(),
                ticket_id: doc.ticket_id,
                error: errorMessage,
            };
        }
    }

    private async buildPayload(doc: LifeLeadDbDocument): Promise<ILifeLeadLmwPayload> {
        const payload: ILifeLeadLmwPayload = {
            ticket_id: Number(doc.ticket_id),
            payment_till_date: doc.payment_till_date || "",
            plan_type: doc.plan_type || "",
            insurer_name: doc.insurer_name || "",
            insurer_id: doc.insurer_id || "",
            first_name: doc.first_name || "",
            last_name: doc.last_name || "",
            plan_name: doc.plan_name || "",
            policy_number: doc.policy_number || "",
            dob: doc.dob || "",
            payment_link: (await this.getBasePaymentUrl(doc.insurer_id)) || "",
            policy_doc_path: doc.policy_doc_path || "",
            source: doc.source || "",
            sub_source: doc.sub_source || "",
            mobile: doc.mobile || "",
            policy_medium: doc.policy_medium || "",
            dealer_id: doc.dealer_id || 0,
            ecs_type: doc.ecs_type || 0,
            frequency: doc.frequency || "",
            policy_start_date: doc.policy_start_date || "",
            base_premium: doc.base_premium || "",
        };

        return payload;
    }

    private async getBasePaymentUrl(insurerId: string | number): Promise<string> {
        if (!insurerId) {
            throw new Error("insurer_id is required to generate payment_link");
        }

        const [configData]: any = await this.configRepository.find({
            config_name: Constants.DB_CONFIG_KEYS.LIFE_INSURANCE_PAYMENT_URL,
        });
        const paymentUrl = configData?.config_value?.[String(insurerId)];
        if (paymentUrl) {
            return paymentUrl;
        }

        return "";
    }

    @ServiceError("LLS002", MessageConstants.ERROR_IN_GETTING_LIFE_UNPROCESSED_DATA)
    private async getPendingDocs(limitNum?: number): Promise<LifeLeadDbDocument[]> {
        const limit = limitNum || Constants.LIFE_LEAD_LMW_PUSH_LIMIT;
        return await this.lifeLeadRepository.find(
            {
                status: { $in: [Constants.LIFE_LEAD_STATUS.NEW, Constants.LIFE_LEAD_STATUS.FAILED] },
                retry: { $lt: Constants.MAX_RETRY_COUNT },
            },
            {},
            { limit, sortOptions: { _id: 1 } },
        );
    }

    @ServiceError("LLS003", MessageConstants.ERROR_IN_MRKING_LIFE_LEAD_IN_PROGRESS)
    private async markAsInProgress(docIds: string[]) {
        await this.lifeLeadRepository.updateMany(
            { _id: { $in: docIds } },
            { $set: { status: Constants.LIFE_LEAD_STATUS.IN_PROGRESS } },
        );
    }

    private async markDocAsSuccess(doc: LifeLeadDbDocument, lmwMongoId: string) {
        await this.lifeLeadRepository.update(
            { _id: doc._id },
            {
                $set: {
                    status: Constants.LIFE_LEAD_STATUS.SUCCESS,
                    retry: 0,
                    lmw_mongo_id: lmwMongoId,
                },
                $unset: { error: 1 },
            },
        );
    }

    private async markDocAsFailed(doc: LifeLeadDbDocument, error: string, payload?: ILifeLeadLmwPayload) {
        const nextRetry = (doc.retry || 0) + 1;
        await this.lifeLeadRepository.update(
            { _id: doc._id },
            {
                $set: {
                    status: Constants.LIFE_LEAD_STATUS.FAILED,
                    retry: nextRetry,
                    error,
                },
            },
        );

        if (nextRetry === Constants.MAX_RETRY_COUNT) {
            await this.sendTerminalFailureAlert(doc, nextRetry);
        }
    }

    private async sendTerminalFailureAlert(doc: LifeLeadDbDocument, retry: number) {
        try {
            await this.slackNotifyService.sendSlackNotification({
                text:
                    "Life renewal lead push failed after maximum retries. Basic Info ``` " +
                    JSON.stringify({
                        ticket_id: doc.ticket_id,
                        rs_mongo_id: doc._id?.toString(),
                        retry,
                    }) +
                    " ``` ",
            });
        } catch (error) {
            this.logger.error("LifeLeadLMWService ~ sendTerminalFailureAlert ~ error:", error);
        }
    }

    private extractErrorMessage(error: any): string {
        if (error?.response?.data) {
            return JSON.stringify(error.response.data);
        }
        if (error?.detail) {
            return typeof error.detail === "string" ? error.detail : JSON.stringify(error.detail);
        }
        if (error?.message) {
            return error.message;
        }
        return JSON.stringify(error) || MessageConstants.INTERNAL_ERROR;
    }

    @ServiceError("LLS004", MessageConstants.ERROR_IN_SENDING_LIFE_LEAD_TO_DST)
    private async sendLifeLeadToDst(doc: LifeLeadDbDocument) {
        const decryptedResponse = await this.decryptProposerDetails(doc);

        let dealerInfo = null;
        if (doc?.dealer_id) {
            dealerInfo = await this.fetchDealerInfoForDst(doc);
        }

        if (!doc?.employee_code && !dealerInfo?.reporting_manager_uuid) {
            throw ResponseFormatter.getFormattedError(
                "LLS005",
                "Employee code not found, cannot proceed with DST lead push",
            );
        }

        const dstRequestBody = this.prepareDstRequestBody(doc, dealerInfo, decryptedResponse);
        const dstResponse = await this.dstAPIService.createLead(
            dstRequestBody,
            String(doc.ticket_id),
            Constants.MODULE_NAMES.LIFE_LEAD,
        );

        const isDstLeadCreated = Boolean(dstResponse?.created_ids?.length);
        const updateData: any = {
            $set: {
                status: isDstLeadCreated ? Constants.LIFE_LEAD_STATUS.SUCCESS : Constants.LIFE_LEAD_STATUS.FAILED,
                retry: isDstLeadCreated ? 0 : (doc.retry || 0) + 1,
                dst_response: dstResponse,
            },
        };
        if (isDstLeadCreated) {
            updateData.$unset = { error: 1 };
        }

        await this.lifeLeadRepository.update({ _id: doc._id }, updateData);

        if (!isDstLeadCreated) {
            return Promise.resolve({ status: false, dst_id: "" });
        }

        return Promise.resolve({ status: true, dst_id: dstResponse.created_ids[0] });
    }

    @ServiceError("LLS005", MessageConstants.ERROR_IN_PREPARING_DST_REQUEST_BODY)
    private async fetchDealerInfoForDst(
        doc: LifeLeadDbDocument,
    ): Promise<{ gcd_code: string; reporting_manager_uuid: string } | null> {
        const [productIdConfig] = await this.configRepository.find({
            config_name: "PRODUCT_ID_MAPPING",
        });
        let productList: any[] = [];

        if (productIdConfig) {
            const today = moment().startOf("day");
            const configUpdatedAt = (productIdConfig as any).updatedAt;
            const configDate = moment(configUpdatedAt).startOf("day");
            if (!configDate.isSame(today, "day")) {
                const freshProducts = await this.channelPartnerAPIService.getProductIdMapping();
                await this.configRepository.findUpdate("PRODUCT_ID_MAPPING", {
                    $set: { "config_value.data": freshProducts },
                });
                productList = freshProducts;
            } else {
                productList = productIdConfig.config_value?.data || [];
            }
        }

        const lifeProduct = productList.find((p: any) => p.name === Constants.PRODUCT_NAMES.LIFE);
        const lifeProductId = lifeProduct?.id;

        const dealerInfo = await this.channelPartnerAPIService.getDealerDetailsV3(
            Constants.MODULE_NAMES.LIFE_LEAD,
            {
                dealer_id: String(doc.dealer_id),
                getAgentMapping: true,
            },
            String(doc.ticket_id),
        );

        let reportingManagerUuid = "";
        if (lifeProductId && dealerInfo?.team_rm_mapping?.length) {
            const rmEntry = dealerInfo.team_rm_mapping.find((entry: any) => entry.product_id === lifeProductId);
            if (rmEntry) {
                reportingManagerUuid = rmEntry.reporting_manager_uuid;
            }
        }

        return {
            gcd_code: dealerInfo?.gcd_code || "",
            reporting_manager_uuid: reportingManagerUuid,
        };
    }

    @ServiceError("LLS006", MessageConstants.ERROR_IN_GETTING_DECRYPTED_DATA)
    private async decryptProposerDetails(doc: LifeLeadDbDocument) {
        let decryptObj: any = {};
        const decryptedResponse = {
            mobile: "",
            email: "",
        };
        if (doc?.mobile && !ValidationUtility.isMobile(doc.mobile)) {
            decryptObj.mobile = doc.mobile;
        }
        if (doc?.email_id && !ValidationUtility.isEmail(doc.email_id)) {
            decryptObj.email = doc.email_id;
        }
        if (Object.keys(decryptObj).length > 0) {
            decryptObj = await this.encryptionService.getDecrypt(decryptObj, String(doc.ticket_id));
            if (decryptObj?.mobile) {
                decryptedResponse.mobile = decryptObj.mobile;
            }
            if (decryptObj?.email) {
                decryptedResponse.email = decryptObj.email;
            }
        }
        return Promise.resolve(decryptedResponse);
    }

    private prepareDstRequestBody(doc: LifeLeadDbDocument, dealerInfo: any, decryptedResponse: any) {
        const mobileNumber = this.getStringValue(decryptedResponse?.mobile);
        const emailId = this.getStringValue(decryptedResponse?.email);
        const dstLead: Record<string, any> = {
            employee_code: this.getStringValue(dealerInfo?.gcd_code),
            employee_uuid: this.getStringValue(dealerInfo?.reporting_manager_uuid),
            name: this.getStringValue([doc.first_name, doc.last_name].filter(Boolean).join(" ")),
            mobile_number: mobileNumber,
            whatsapp_mobile_number: this.getStringValue(mobileNumber),
            email_id: emailId,
            primary_address: this.getStringValue(doc.customer_address || ""),
            secondary_address: this.getStringValue(doc.secondary_address || ""),
            city: this.getStringValue(doc.city),
            pincode: this.getStringValue(doc.pincode || doc.pin_code),
            gender: this.getStringValue(doc.gender || doc.customer_gender || "other"),
            dob: this.getStringValue(doc.dob),
            meeting_date: moment().format("YYYY-MM-DD"),
            meeting_time: moment().format("HH:mm"),
            campaign: `Renewal ${moment(doc.payment_till_date).format("MMMM YYYY")}`,
            sub_campaign: "Life",
            interested_to_buy: "",
            interested_lob: "",
            lead_source: "Renewal Service",
            insurer: this.getStringValue(doc.insurer_name),
            policy_number: this.getStringValue(doc.policy_number),
            renewal_due_date: this.getStringValue(doc.payment_till_date),
            due_premium: "",
            premium_paying_term: this.getStringValue(doc.premium_paying_term),
            policy_term: "",
            product_name: this.getStringValue(doc.plan_name),
            sum_assured: "",
            premium_frequency: this.getStringValue(doc.frequency),
            renewal_link: "",
        };

        return {
            lob: "life",
            data: [dstLead],
        };
    }

    private getStringValue(value: unknown): string {
        if (value === undefined || value === null) {
            return "";
        }

        return String(value).trim();
    }

    private async publishPolicyDocumentSyncEvent(doc: LifeLeadDbDocument, lmwMongoId: string) {
        const policyDocumentLink = doc?.policy_doc_path;
        if (!lmwMongoId || !policyDocumentLink || policyDocumentLink.includes("amazonaws.com")) {
            return;
        }

        await this.rabbitMqClient.producer(
            Constants.QUEUE_CONFIG.policyDocumentSyncExchange,
            Constants.QUEUE_CONFIG.policyDocumentSyncRoutingKey,
            {
                lob: Constants.PRODUCT_TYPE_MAPPING.life,
                lmw_mongo_id: lmwMongoId,
                itms_ticket_id: doc.ticket_id,
                doc_id: policyDocumentLink,
            },
        );
    }
}
