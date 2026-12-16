import { Controller, Get, Query } from "@nestjs/common";
import { ReminderEligibilityCronService } from "../services/reminderEligibilityCron.service";
import { ReminderCommunicationCronService } from "../services/reminderCommunicationCron.service";
import { ReminderPtdMovementCronService } from "../services/reminderPtdMovementCron.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Controller("life-insurance-payment-reminder")
export class LifeInsurancePaymentReminderController {
    constructor(
        private readonly eligibilityCronService: ReminderEligibilityCronService,
        private readonly communicationCronService: ReminderCommunicationCronService,
        private readonly ptdMovementCronService: ReminderPtdMovementCronService,
    ) {}

    /**
     * Get eligible tickets for sending communication reminders
     * @author Jhalak Kumar
     */
    @Get("/get-eligible-tickets")
    async getEligibleTickets(@Query("is_rb_request") isRbRequest?: string) {
        try {
            const isRbRequestNum = isRbRequest !== undefined ? parseInt(isRbRequest, 10) : undefined;
            const result = await this.eligibilityCronService.getEligibleTickets(isRbRequestNum);
            return result;
        } catch (error) {
            return ResponseFormatter.getFormattedError(
                "LIPR001",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(error),
            );
        }
    }

    /**
     * Send communication reminders to eligible tickets
     * @param limit optional batch size
     * @author Jhalak Kumar
     */
    @Get("/send-communication-reminders")
    async sendCommunicationReminders(@Query("limit") limit?: string) {
        try {
            const result = await this.communicationCronService.sendCommunicationReminders(
                limit ? parseInt(limit, 10) : undefined,
            );
            return result;
        } catch (error) {
            return ResponseFormatter.getFormattedError(
                "LIPR002",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(error),
            );
        }
    }

    /**
     * Check if PTD has moved for eligible tickets
     * @param limit optional batch size; if not provided uses Constants.LIFE_INSURANCE_PTD_MOVEMENT_BATCH_SIZE
     * @author Jhalak Kumar
     */
    @Get("/check-ptd-movement")
    async checkPtdMovement(@Query("limit") limit?: string) {
        try {
            const result = await this.ptdMovementCronService.checkPtdMovement(limit ? parseInt(limit, 10) : undefined);
            return result;
        } catch (error) {
            return ResponseFormatter.getFormattedError(
                "LIPR003",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(error),
            );
        }
    }
}
