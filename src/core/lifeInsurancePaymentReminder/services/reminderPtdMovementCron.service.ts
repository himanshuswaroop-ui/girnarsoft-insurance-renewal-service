import { Injectable } from "@nestjs/common";
import { InjectConnection } from "@nestjs/typeorm";
import { Connection } from "typeorm";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Inject } from "@nestjs/common";
import { LifeInsurancePaymentReminderRepository } from "../repositories/lifeInsurancePaymentReminder.repository";
import { ReminderStatus } from "../interfaces/lifeInsurancePaymentReminder.interface";
import moment from "moment";
import { Constants } from "src/config/constants/constants";

@Injectable()
export class ReminderPtdMovementCronService {
    constructor(
        @InjectConnection()
        private readonly itmsConnection: Connection,
        private readonly reminderRepository: LifeInsurancePaymentReminderRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    /**
     * Cron C - PTD Movement / Cleanup
     * Detects changes in payment_till_date and closes outdated ACTIVE docs
     * @param limit optional batch size; defaults to Constants.LIFE_INSURANCE_PTD_MOVEMENT_BATCH_SIZE
     */
    async checkPtdMovement(limit?: number) {
        try {
            const batchLimit = limit ?? Constants.LIFE_INSURANCE_PTD_MOVEMENT_BATCH_SIZE;
            this.logger.info("ReminderPtdMovementCronService ~ processPtdMovementCron ~ Started");

            const todayStr = moment().format("YYYY-MM-DD");
            const activeDocs = await this.reminderRepository.find(
                {
                    status: ReminderStatus.ACTIVE,
                    ptd_last_checked_at: { $ne: todayStr },
                },
                { sort: { ptd_last_checked_at: 1, _id: 1 }, limit: batchLimit },
            );

            this.logger.info(
                `ReminderPtdMovementCronService ~ Found ${activeDocs.length} active reminders (batch limit: ${batchLimit})`,
            );

            let updatedCount = 0;

            for (const doc of activeDocs) {
                try {
                    // Fetch current PTD and frequency from MySQL
                    const currentPtdData = await this.getCurrentPtdAndFrequencyFromMySQL(doc.ticket_id);

                    if (!currentPtdData || !currentPtdData.payment_till_date) {
                        this.logger.warn(
                            `ReminderPtdMovementCronService ~ No PTD found for ticket_id: ${doc.ticket_id}`,
                        );
                        await this.reminderRepository.updateOne(
                            { _id: doc._id },
                            { $set: { ptd_last_checked_at: todayStr } },
                        );
                        continue;
                    }

                    const currentPtdDate = moment(currentPtdData.payment_till_date).startOf("day");
                    const docPtdDate = moment(doc.last_payment_till_date, "YYYY-MM-DD").startOf("day");
                    const today = moment().startOf("day");

                    // Only close when PTD moved forward AND new PTD is in the future (customer paid, next due is ahead)
                    if (currentPtdDate.isAfter(docPtdDate) && currentPtdDate.isAfter(today)) {
                        await this.reminderRepository.updateOne(
                            { _id: doc._id },
                            {
                                $set: {
                                    status: ReminderStatus.CLOSED,
                                    closed_reason: "PTD_MOVED",
                                    closed_on: new Date(),
                                },
                            },
                        );

                        updatedCount++;
                        this.logger.info(
                            `ReminderPtdMovementCronService ~ Closed reminder for ticket_id: ${
                                doc.ticket_id
                            } due to PTD movement (old PTD: ${
                                doc.last_payment_till_date
                            }, new PTD: ${currentPtdDate.format("YYYY-MM-DD")})`,
                        );
                    } else if (currentPtdDate.isAfter(docPtdDate)) {
                        // PTD moved forward but new PTD is still in the past (e.g. Dec→Jan when we're in Feb) – update doc to new cycle, don't close
                        const newPtdStr = currentPtdDate.format("YYYY-MM-DD");
                        const expiredOnStr = moment(currentPtdDate).add(365, "days").format("YYYY-MM-DD");
                        const nextEligibleDate = this.getInitialEligibleDate(
                            newPtdStr,
                            currentPtdData.frequency || doc.frequency,
                        );
                        await this.reminderRepository.updateOne(
                            { _id: doc._id },
                            {
                                $set: {
                                    ptd_last_checked_at: moment().format("YYYY-MM-DD"),
                                    last_payment_till_date: newPtdStr,
                                    expired_on: expiredOnStr,
                                    next_eligible_date: nextEligibleDate,
                                    ...(currentPtdData.frequency ? { frequency: currentPtdData.frequency } : {}),
                                },
                            },
                        );
                    } else if (currentPtdDate.isBefore(docPtdDate)) {
                        this.logger.warn(
                            `ReminderPtdMovementCronService ~ PTD moved backward for ticket_id: ${doc.ticket_id}`,
                        );
                        await this.reminderRepository.updateOne(
                            { _id: doc._id },
                            { $set: { ptd_last_checked_at: moment().format("YYYY-MM-DD") } },
                        );
                    } else {
                        await this.reminderRepository.updateOne(
                            { _id: doc._id },
                            { $set: { ptd_last_checked_at: moment().format("YYYY-MM-DD") } },
                        );
                    }
                } catch (error) {
                    this.logger.error(`ReminderPtdMovementCronService ~ Error processing reminder ${doc._id}:`, error);
                }
            }

            const expiredCount = await this.closeExpiredReminders();

            this.logger.info(
                `ReminderPtdMovementCronService ~ Completed. Updated: ${updatedCount}, Expired: ${expiredCount}`,
            );

            return Promise.resolve({
                success: true,
                total: activeDocs.length,
                batchLimit,
            });
        } catch (error) {
            this.logger.error("ReminderPtdMovementCronService ~ checkPtdMovement ~ Error:", error);
            return Promise.reject(error);
        }
    }

    /**
     * Get current payment_till_date and frequency from MySQL
     */
    private async getCurrentPtdAndFrequencyFromMySQL(ticketId: number) {
        try {
            const query = `
                SELECT payment_till_date, premium_frequency as frequency
                FROM tbl_ins_life_tickets_payment_reminder
                WHERE ticket_id = ?
                AND payment_till_date IS NOT NULL
                ORDER BY payment_till_date DESC
                LIMIT 1
            `;

            const result = await this.itmsConnection.query(query, [ticketId]);

            if (result && result.length > 0) {
                return {
                    payment_till_date: result[0].payment_till_date || null,
                    frequency: result[0].frequency || null,
                };
            }

            return null;
        } catch (error) {
            this.logger.error(
                `ReminderPtdMovementCronService ~ getCurrentPtdAndFrequencyFromMySQL ~ Error for ticket_id ${ticketId}:`,
                error,
            );
            return null;
        }
    }

    /**
     * Close expired reminders (beyond 365 days)
     */
    private async closeExpiredReminders() {
        try {
            const todayStr = moment().format("YYYY-MM-DD");

            const findCondition = {
                status: ReminderStatus.ACTIVE,
                expired_on: { $lt: todayStr },
            };

            const updateCondition = {
                $set: {
                    status: ReminderStatus.CLOSED,
                    closed_reason: "EXPIRED",
                    closed_on: new Date(),
                },
            };

            const result: any = await this.reminderRepository.updateMany(findCondition, updateCondition);
            return result?.modifiedCount ?? result?.nModified ?? result?.n ?? 0;
        } catch (error) {
            this.logger.error("ReminderPtdMovementCronService ~ closeExpiredReminders ~ Error:", error);
            return 0;
        }
    }

    /**
     * Re-seed next_eligible_date from the earliest reminder offset when the cycle changes.
     */
    private getInitialEligibleDate(paymentTillDate: string, frequency: string): string {
        const offsets = Constants.LIFE_INSURANCE_FREQUENCY[frequency] || [0];
        const earliestOffset = Math.max(...offsets);
        return moment(paymentTillDate).subtract(earliestOffset, "days").format("YYYY-MM-DD");
    }
}
