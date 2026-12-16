import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { IPolicyDocumentSyncEvent } from "../interfaces/policyDocumentSync.interface";
import { HealthPolicyDocumentSyncService } from "./healthPolicyDocumentSync.service";
import { LifePolicyDocumentSyncService } from "./lifePolicyDocumentSync.service";
import { MotorPolicyDocumentSyncService } from "./motorPolicyDocumentSync.service";

@Injectable()
export class PolicyDocumentSyncConsumerService {
    constructor(
        private readonly motorPolicyDocumentSyncService: MotorPolicyDocumentSyncService,
        private readonly healthPolicyDocumentSyncService: HealthPolicyDocumentSyncService,
        private readonly lifePolicyDocumentSyncService: LifePolicyDocumentSyncService,
    ) {}

    async processConsumerData(event: IPolicyDocumentSyncEvent) {
        let response: { success: boolean; reQueue: boolean; responseData: any };
        switch (event?.lob) {
            case Constants.PRODUCT_TYPE_MAPPING.motor:
                response = await this.motorPolicyDocumentSyncService.processConsumerData(event);
                break;
            case Constants.PRODUCT_TYPE_MAPPING.health:
                response = await this.healthPolicyDocumentSyncService.processConsumerData(event);
                break;
            case Constants.PRODUCT_TYPE_MAPPING.life:
                response = await this.lifePolicyDocumentSyncService.processConsumerData(event);
                break;
            default:
                response = { success: true, reQueue: false, responseData: event };
        }
        return response;
    }
}
