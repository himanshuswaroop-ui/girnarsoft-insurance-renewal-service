import { Controller, Get, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RenewalNoticeAlertService } from "../services/renewalNoticeAlertService";

@ApiTags("RenewalNoticeAlert")
@Controller("/renewal-notice-alerts/v1")
export class RenewalNoticeAlertController {
    constructor(private readonly renewalNoticeAlertService: RenewalNoticeAlertService) {}
    @Get("/alerts")
    async getFailedNotices() {
        try {
            const response = await this.renewalNoticeAlertService.processFailedNotices();
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/escalation-alert")
    async handleEscalationAlerts(@Query("days") days: number, @Query("escalationLevel") escalationLevel: number) {
        try {
            const response = await this.renewalNoticeAlertService.processEscalationRecords(days, escalationLevel);
            return response;
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
