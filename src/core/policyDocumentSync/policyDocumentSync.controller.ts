import { Body, Controller, Post } from "@nestjs/common";
import { IPolicyDocumentSyncEvent } from "./interfaces/policyDocumentSync.interface";
import { PolicyDocumentSyncConsumerService } from "./services/policyDocumentSyncConsumer.service";

@Controller("/policy-document-sync/v1")
export class PolicyDocumentSyncController {
    constructor(private readonly policyDocumentSyncConsumerService: PolicyDocumentSyncConsumerService) {}

    @Post("/process")
    async processConsumerData(@Body() event: IPolicyDocumentSyncEvent) {
        return this.policyDocumentSyncConsumerService.processConsumerData(event);
    }
}
