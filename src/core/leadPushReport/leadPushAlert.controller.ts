import { Controller, Get, Query, Param } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { LeadPushAlertService } from "./services/leadPushAlert.service";
@ApiTags("LeadPushAlert")
@Controller("/lead-push-alerts/v1/:productType")
export class LeadPushAlertController {
    constructor(private readonly leadPushAlertService: LeadPushAlertService) {}
    @Get("/alerts")
    async getFailedLeads(@Param("productType") productType: string) {
        try {
            const response = await this.leadPushAlertService.processFailedLeads(productType);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/escalation-alert")
    async handleEscalationAlerts(
        @Param("productType") productType: string,
        @Query("days") days: number,
        @Query("escalationLevel") escalationLevel: number,
    ) {
        try {
            const response = await this.leadPushAlertService.processEscalationRecords(
                days,
                escalationLevel,
                productType,
            );
            return response;
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
