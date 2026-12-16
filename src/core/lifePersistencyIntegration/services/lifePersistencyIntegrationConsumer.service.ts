import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { LifePersistencyIntegrationRepository } from "../repositories/lifePersistencyIntegration.repository";
import { ILifePersistencyQueueData } from "../interfaces/lifePersistencyIntegration.interface";
import { Constants } from "src/config/constants/constants";
import { ServiceError } from "src/decorators/service-error.decorator";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class LifePersistencyIntegrationConsumerService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private lifePersistencyIntegrationRepository: LifePersistencyIntegrationRepository,
    ) {}

    @ServiceError("LPICS001", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_CONSUMER_FAILED)
    async processConsumerData(queueData: ILifePersistencyQueueData) {
        const policyNumber = queueData?.policy_number;
        const ticketId = queueData?.parent_ticket_id;
        const insurerId = queueData?.insurer_id;
        const insurerName = queueData?.insurer_name;

        if (!policyNumber || !ticketId || !insurerId) {
            this.logger.warn(
                "LifePersistencyIntegrationConsumerService ~ processConsumerData ~ Missing required fields",
                {
                    hasPolicyNumber: !!policyNumber,
                    hasTicketId: !!ticketId,
                    hasInsurerId: !!insurerId,
                },
            );
            return Promise.resolve({ success: false, reQueue: false });
        }

        const document = {
            policy_number: policyNumber,
            parent_ticket_id: ticketId,
            insurer_id: insurerId,
            insurer_name: insurerName,
            status: Constants.LIFE_PERSISTENCY_INTEGRATION_STATUS.NEW,
            retry: 0,
        };

        await this.lifePersistencyIntegrationRepository.create(document);

        this.logger.debug("LifePersistencyIntegrationConsumerService ~ processConsumerData ~ Stored", {
            policy_number: policyNumber,
            parent_ticket_id: ticketId,
        });

        return Promise.resolve({ success: true, reQueue: false });
    }
}
