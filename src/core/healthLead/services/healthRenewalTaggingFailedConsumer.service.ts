import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { IHealthRenewalTaggingFailedDoc } from "../interfaces/healthRenewalTaggingFailed.interface";
import { HealthRenewalTaggingFailedRepository } from "../repositories/healthRenewalTaggingFailed.repository";

@Injectable()
export class HealthRenewalTaggingFailedConsumerService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly healthRenewalTaggingFailedRepository: HealthRenewalTaggingFailedRepository,
    ) {}

    async processConsumerData(queueData: any) {
        try {
            const doc: IHealthRenewalTaggingFailedDoc = {
                itms_ticket_id: queueData.itms_ticket_id,
                policy_type: queueData.policy_type || null,
                insurer_name: queueData.insurer_name || null,
                case_type: queueData.case_type || null,
                policy_start_date: queueData.policy_start_date || null,
                policy_end_date: queueData.policy_end_date || null,
                policy_tenure: queueData.policy_tenure || null,
                booking_date: queueData.booking_date || null,
                previous_policy_no: queueData.previous_policy_no || "",
                failed_reason: queueData.failed_reason || null,
                policy_document_url: queueData.policy_document_url || null,
            };

            const result = await this.healthRenewalTaggingFailedRepository.createIfNotExists(doc);

            if (!result.created) {
                this.logger.debug(
                    "HealthRenewalTaggingFailedConsumerService ~ processConsumerData ~ Duplicate skipped",
                    { itms_ticket_id: doc.itms_ticket_id },
                );
            } else {
                this.logger.debug(
                    "HealthRenewalTaggingFailedConsumerService ~ processConsumerData ~ Document created",
                    { itms_ticket_id: doc.itms_ticket_id },
                );
            }

            return Promise.resolve({
                success: true,
                reQueue: false,
                responseData: result.doc,
            });
        } catch (err) {
            this.logger.error("HealthRenewalTaggingFailedConsumerService ~ processConsumerData ~ err:", err);
            return Promise.resolve({
                success: false,
                reQueue: false,
                responseData: queueData,
            });
        }
    }
}
