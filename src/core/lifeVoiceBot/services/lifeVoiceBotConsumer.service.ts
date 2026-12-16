import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { ILifeVoiceBotQueueData } from "../interfaces/lifeVoiceBot.interface";
import { LifeVoiceBotRepository } from "../repositories/lifeVoiceBot.repository";

@Injectable()
export class LifeVoiceBotConsumerService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly lifeVoiceBotRepository: LifeVoiceBotRepository,
    ) {}

    async processConsumerData(queueData: ILifeVoiceBotQueueData) {
        const document = this.prepareDocument(queueData);
        const itmsTicketId = Number(queueData.itms_ticket_id);
        const paymentTillDate = document.payment_till_date;

        if (itmsTicketId && paymentTillDate) {
            const existingDocument = await this.lifeVoiceBotRepository.findOne({
                itms_ticket_id: itmsTicketId,
                $or: [{ payment_till_date: paymentTillDate }, { ptd: paymentTillDate }],
            });

            if (existingDocument) {
                this.logger.debug("LifeVoiceBotConsumerService ~ processConsumerData ~ Duplicate skipped", {
                    id: existingDocument?._id,
                    itms_ticket_id: itmsTicketId,
                    payment_till_date: paymentTillDate,
                });

                return Promise.resolve({
                    success: true,
                    reQueue: false,
                    responseData: existingDocument,
                });
            }
        }

        const createdDocument = await this.lifeVoiceBotRepository.create(document);

        this.logger.debug("LifeVoiceBotConsumerService ~ processConsumerData ~ Stored", {
            id: createdDocument?._id,
        });

        return Promise.resolve({
            success: true,
            reQueue: false,
            responseData: createdDocument,
        });
    }

    private prepareDocument(queueData: ILifeVoiceBotQueueData): Record<string, any> {
        if (queueData && typeof queueData === "object" && !Array.isArray(queueData)) {
            const itmsTicketId = Number(queueData.itms_ticket_id);
            const paymentTillDate = queueData.ptd;
            const document: Record<string, any> = {
                policy_number: queueData.policy_number,
                itms_ticket_id: queueData.itms_ticket_id,
                customer_name: queueData.customer_name,
                email_encrypted: queueData.email_encrypted,
                mobile_encrypted: queueData.mobile_encrypted,
                policy_start_date: queueData.policy_start_date,
                policy_end_date: queueData.policy_end_date,
                premium_payment_term: queueData.premium_payment_term,
                policy_status: queueData.policy_status,
                ecs_status: queueData.ecs_status,
                plan_type: queueData.plan_type,
                insurer_name: queueData.insurer_name,
                insurer_id: queueData.insurer_id,
                plan_name: queueData.plan_name,
                sub_plan_name: queueData.sub_plan_name,
                premium_frequency: queueData.premium_frequency,
                sum_assured: queueData.sum_assured,
                collected_amount: String(queueData.collected_amount),
                is_rb_request: queueData.is_rb_request,
            };

            if (itmsTicketId !== undefined) {
                document.itms_ticket_id = itmsTicketId;
            }

            if (paymentTillDate) {
                document.payment_till_date = paymentTillDate;
            }

            const premiumPaymentTerm = this.getPremiumPaymentTerm(queueData);
            if (premiumPaymentTerm !== undefined) {
                document.premium_payment_term = premiumPaymentTerm;
            } else {
                delete document.premium_payment_term;
            }

            return document;
        }

        return { payload: queueData };
    }

    private getPremiumPaymentTerm(document: Record<string, any>): number | undefined {
        if (document?.premium_payment_term === undefined || document?.premium_payment_term === null) {
            return undefined;
        }

        if (typeof document.premium_payment_term === "string" && document.premium_payment_term.trim() === "") {
            return undefined;
        }

        const premiumPaymentTermValue = this.extractNumberValue(document.premium_payment_term);
        const premiumPaymentTerm = Number(premiumPaymentTermValue);
        return Number.isNaN(premiumPaymentTerm) ? undefined : premiumPaymentTerm;
    }

    private extractNumberValue(value: any): any {
        if (typeof value !== "string") {
            return value;
        }

        const match = value.match(/\d+/);
        return match ? match[0] : value;
    }
}
