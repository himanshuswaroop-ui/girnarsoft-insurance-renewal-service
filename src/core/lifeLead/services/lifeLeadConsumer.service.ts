import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Constants } from "src/config/constants/constants";
import { ILifeLeadQueueData } from "../interfaces/lifeLead.interface";
import { LifeLeadRepository } from "../repositories/lifeLead.repository";

@Injectable()
export class LifeLeadConsumerService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly lifeLeadRepository: LifeLeadRepository,
    ) {}

    async processConsumerData(queueData: ILifeLeadQueueData) {
        try {
            const ticketId =
                !queueData?.ticket_id || `${queueData.ticket_id}`.trim() === ""
                    ? undefined
                    : Number(queueData.ticket_id);

            if (ticketId === undefined || Number.isNaN(ticketId)) {
                this.logger.warn("LifeLeadConsumerService ~ processConsumerData ~ Invalid ticket_id", {
                    ticket_id: queueData?.ticket_id,
                });

                return Promise.resolve({
                    success: false,
                    reQueue: false,
                    responseData: queueData,
                });
            }

            const paymentTillDate = queueData?.payment_till_date;
            if (paymentTillDate) {
                const existingDocument = await this.lifeLeadRepository.findOne({
                    ticket_id: ticketId,
                    $or: [{ payment_till_date: paymentTillDate }, { ptd: paymentTillDate }],
                });

                if (existingDocument) {
                    this.logger.debug("LifeLeadConsumerService ~ processConsumerData ~ Duplicate skipped", {
                        id: existingDocument?._id,
                        ticket_id: ticketId,
                        payment_till_date: paymentTillDate,
                    });

                    return Promise.resolve({
                        success: true,
                        reQueue: false,
                        responseData: existingDocument,
                    });
                }
            }

            const document = this.prepareDocument(queueData, ticketId);
            const createdDocument = await this.lifeLeadRepository.create(document);

            this.logger.debug("LifeLeadConsumerService ~ processConsumerData ~ Stored", {
                id: createdDocument?._id,
                ticket_id: ticketId,
            });

            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: createdDocument,
            });
        } catch (err) {
            this.logger.error("LifeLeadConsumerService ~ processConsumerData ~ err:", err);
            return Promise.resolve({
                success: false,
                reQueue: false,
                responseData: queueData,
            });
        }
    }

    private prepareDocument(queueData: ILifeLeadQueueData, ticketId: number): Record<string, any> {
        const document: Record<string, any> = {
            ...queueData,
            ticket_id: ticketId,
            status: Constants.LIFE_LEAD_STATUS.NEW,
            retry: 0,
        };
        if (queueData?.policy_doc_path) {
            document.policy_doc_path = this.preparePolicyDocLink(queueData.policy_doc_path);
        }
        return document;
    }

    private preparePolicyDocLink(policyDocPath: string): string {
        const docPath = policyDocPath.trim();
        if (/^https?:\/\//i.test(docPath) || /^[0-9a-f]{32}$/i.test(docPath)) {
            return docPath;
        }
        return `${Constants.GIBPL_S3_BASE_URL.replace(/\/+$/, "")}/${docPath.replace(/^\/+/, "")}`;
    }
}
