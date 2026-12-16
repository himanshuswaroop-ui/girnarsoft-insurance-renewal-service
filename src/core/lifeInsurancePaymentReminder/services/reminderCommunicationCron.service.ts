import { Injectable } from "@nestjs/common";
import { Inject } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { LifeInsurancePaymentReminderRepository } from "../repositories/lifeInsurancePaymentReminder.repository";
import {
    ReminderFrequency,
    ReminderStatus,
    CommunicationStatus,
    CommunicationType,
    IReminderSent,
} from "../interfaces/lifeInsurancePaymentReminder.interface";
import moment from "moment";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { Constants } from "src/config/constants/constants";

@Injectable()
export class ReminderCommunicationCronService {
    constructor(
        private readonly reminderRepository: LifeInsurancePaymentReminderRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly communicationService: CommunicationAPIService,
        private readonly utmTrackerService: UTMTrackerService,
        private readonly configRepository: ConfigRepository,
    ) {}

    /**
     * Cron B - Communication Sender
     * Sends reminders based on eligibility stored in MongoDB
     * @param limit optional batch size; defaults to Constants.LIFE_INSURANCE_COMM_CRON_BATCH_SIZE
     */
    async sendCommunicationReminders(limit?: number) {
        try {
            const batchLimit = limit ?? Constants.LIFE_INSURANCE_COMM_CRON_BATCH_SIZE;
            this.logger.info("ReminderCommunicationCronService ~ processCommunicationCron ~ Started");

            const today = moment().startOf("day").format("YYYY-MM-DD");

            const eligibleDocs = await this.reminderRepository.find(
                {
                    status: ReminderStatus.ACTIVE,
                    next_eligible_date: { $lte: today },
                },
                {
                    sort: { next_eligible_date: 1 },
                    limit: batchLimit,
                },
            );

            this.logger.info(`ReminderCommunicationCronService ~ Found ${eligibleDocs.length} eligible reminders`);

            let sentCount = 0;
            let failedCount = 0;

            for (const doc of eligibleDocs) {
                try {
                    const remindersToSend = this.calculateReminders(doc, today);

                    if (remindersToSend.length === 0) {
                        // Advance next_eligible_date so doc is not reselected every run.
                        // Prefer earliest upcoming reminder date (e.g. Mar 15 for T-7) so we don't miss it.
                        // Fall back to next cycle PTD if no future reminders.
                        const nextDate =
                            this.getEarliestUpcomingReminderDate(doc, today) ||
                            this.getNextCycleEligibleDate(doc, today);
                        if (nextDate) {
                            await this.reminderRepository.updateOne(
                                { _id: doc._id },
                                { $set: { next_eligible_date: nextDate } },
                            );
                        }
                        continue;
                    }

                    let successCount = 0;
                    let failureCount = 0;
                    let lastSuccessfulNextDate: Date | null = null;

                    for (const reminder of remindersToSend) {
                        try {
                            // Send communication with reminder type
                            await this.sendCommunication(doc, reminder.type);

                            // Update reminder document
                            const reminderSent: IReminderSent = {
                                reminder_type: reminder.type,
                                sent_on: new Date(),
                                communication_type: CommunicationType.EMAIL,
                                status: CommunicationStatus.SENT,
                            };

                            await this.reminderRepository.updateOne(
                                { _id: doc._id },
                                {
                                    $push: { reminders_sent: reminderSent },
                                    $set: {
                                        next_eligible_date: moment(reminder.nextDate).format("YYYY-MM-DD"),
                                    },
                                },
                            );

                            successCount++;
                            lastSuccessfulNextDate = reminder.nextDate;
                            sentCount++;
                            this.logger.info(
                                `ReminderCommunicationCronService ~ Sent ${reminder.type} reminder for ticket_id: ${doc.ticket_id}`,
                            );
                        } catch (error) {
                            failureCount++;
                            failedCount++;
                            this.logger.error(
                                `ReminderCommunicationCronService ~ Failed to send ${reminder.type} reminder for ticket_id: ${doc.ticket_id}:`,
                                error,
                            );

                            // Track failure for this specific reminder instead of marking entire document as failed
                            const reminderFailed: IReminderSent = {
                                reminder_type: reminder.type,
                                sent_on: new Date(),
                                communication_type: CommunicationType.EMAIL,
                                status: CommunicationStatus.FAILED,
                            };

                            // Add failed reminder to reminders_sent array
                            // Don't update comm_status or next_eligible_date so other reminders can still be processed
                            await this.reminderRepository.updateOne(
                                { _id: doc._id },
                                {
                                    $push: { reminders_sent: reminderFailed },
                                    // Keep comm_status as PENDING so failed reminders can be retried
                                },
                            );
                        }
                    }

                    // After processing all reminders in the batch, update comm_status based on results
                    if (successCount > 0 && failureCount === 0) {
                        // All reminders succeeded - mark as SENT
                        await this.reminderRepository.updateOne(
                            { _id: doc._id },
                            {
                                $set: {
                                    comm_status: CommunicationStatus.SENT,
                                    // Ensure next_eligible_date is set to the last successful reminder's next date
                                    next_eligible_date: lastSuccessfulNextDate
                                        ? moment(lastSuccessfulNextDate).format("YYYY-MM-DD")
                                        : undefined,
                                },
                            },
                        );
                    } else if (successCount > 0 && failureCount > 0) {
                        // Some succeeded, some failed - keep as PENDING so failed ones can be retried
                        // But ensure next_eligible_date is updated if we have a successful one
                        if (lastSuccessfulNextDate) {
                            await this.reminderRepository.updateOne(
                                { _id: doc._id },
                                {
                                    $set: {
                                        next_eligible_date: moment(lastSuccessfulNextDate).format("YYYY-MM-DD"),
                                        // Keep comm_status as PENDING to allow retry of failed reminders
                                    },
                                },
                            );
                        }
                    }
                    // If all failed (successCount === 0), comm_status stays PENDING and next_eligible_date unchanged
                } catch (error) {
                    this.logger.error(
                        `ReminderCommunicationCronService ~ Error processing reminder ${doc._id}:`,
                        error,
                    );
                }
            }

            this.logger.info(
                `ReminderCommunicationCronService ~ Completed. Sent: ${sentCount}, Failed: ${failedCount}, Fetched: ${eligibleDocs.length} (batch limit: ${batchLimit})`,
            );

            return Promise.resolve({
                success: true,
                sent: sentCount,
                failed: failedCount,
                total: eligibleDocs.length,
                batchLimit,
            });
        } catch (error) {
            this.logger.error("ReminderCommunicationCronService ~ processCommunicationCron ~ Error:", error);
            throw error;
        }
    }

    /**
     * Calculate which reminders need to be sent based on frequency and offsets
     * Only sends reminders for dates >= today (skips past reminders)
     */
    private calculateReminders(doc: any, today: string): Array<{ type: string; nextDate: Date }> {
        const reminders: any[] = [];
        const ptdDate = doc.last_payment_till_date;

        const config = this.getFrequencyConfig(doc.frequency);
        if (!config) {
            return reminders;
        }

        if (moment(doc.expired_on).isBefore(today)) {
            return reminders;
        }

        for (const offset of config.offsets) {
            const reminderType = `T-${offset}`;

            const nextReminderDate = this.findNextReminderDate(ptdDate, doc.frequency, offset, today, doc.expired_on);

            if (!nextReminderDate) {
                continue;
            }

            if (nextReminderDate.isSameOrBefore(today, "day")) {
                const alreadySent = this.isReminderAlreadySent(
                    doc.reminders_sent || [],
                    reminderType,
                    nextReminderDate.toDate(),
                    doc.frequency,
                );
                if (!alreadySent) {
                    // Calculate next eligible date after sending this reminder
                    const nextEligibleDate = this.calculateNextEligibleDateAfterReminder(
                        ptdDate,
                        doc.frequency,
                        nextReminderDate.toDate(),
                        offset,
                    );
                    reminders.push({
                        type: reminderType,
                        nextDate: nextEligibleDate,
                    });
                }
            }
        }
        return reminders;
    }

    /**
     * Find the next reminder date for a given offset that is >= today
     * Reminders are sent BEFORE payment due date (T-7, T-15)
     * Handles recurring frequencies (monthly, quarterly, etc.)
     */
    private findNextReminderDate(
        ptdDate: string,
        frequency: string,
        offset: number,
        today: string,
        expiredOn: string,
    ): moment.Moment | null {
        const currentCyclePtd = moment(ptdDate).startOf("day");
        const maxIterations = 100; // Safety limit
        let iterations = 0;

        while (iterations < maxIterations) {
            // Reminder date = payment_till_date - offset (T-7 means 7 days before PTD)
            const reminderDate = currentCyclePtd.clone().subtract(offset, "days");

            // If reminder date is >= today and payment_till_date <= expired_on, this is valid
            if (reminderDate.isSameOrAfter(today, "day") && currentCyclePtd.isSameOrBefore(expiredOn, "day")) {
                return reminderDate;
            }

            // If payment_till_date is past expiry, no more reminders
            if (currentCyclePtd.isAfter(expiredOn, "day")) {
                return null;
            }

            // Move to next cycle based on frequency
            this.advanceByFrequency(currentCyclePtd, frequency);
            iterations++;
        }

        return null;
    }

    /**
     * Check if a reminder was already sent for the same cycle
     */
    private isReminderAlreadySent(
        remindersSent: IReminderSent[],
        reminderType: string,
        reminderDate: Date,
        frequency: string,
    ): boolean {
        const reminderMoment = moment(reminderDate).startOf("day");
        let windowDays: number;
        switch (frequency) {
            case ReminderFrequency.MONTHLY:
                windowDays = 7;
                break;
            case ReminderFrequency.QUARTERLY:
                windowDays = 14;
                break;
            case ReminderFrequency.HALF_YEARLY:
                windowDays = 30;
                break;
            case ReminderFrequency.YEARLY:
                windowDays = 60;
                break;
            default:
                windowDays = 1;
        }
        const windowStart = reminderMoment.clone().subtract(windowDays, "days");
        const windowEnd = reminderMoment.clone().add(windowDays, "days");

        return remindersSent.some((sent) => {
            if (sent.reminder_type !== reminderType) {
                return false;
            }
            const sentMoment = moment(sent.sent_on);
            return sentMoment.isBetween(windowStart, windowEnd, null, "[]");
        });
    }

    /**
     * Calculate next eligible date after sending a reminder
     * Returns the next reminder date in the current cycle, or start of next cycle if all reminders sent
     * For T-7/T-15: reminder date = payment_till_date - offset
     */
    private calculateNextEligibleDateAfterReminder(
        ptdDate: string,
        frequency: string,
        reminderDate: Date,
        offset: number,
    ): Date {
        const reminderMoment = moment(reminderDate);

        // Find which cycle this reminder belongs to
        const cyclePtd = moment(ptdDate).startOf("day");
        const config = this.getFrequencyConfig(frequency);
        if (!config) {
            return moment(reminderDate).add(1, "day").toDate();
        }

        // Find the cycle containing this reminder date
        const maxIterations = 100;
        let iterations = 0;

        while (iterations < maxIterations) {
            // Calculate reminder dates for this cycle (PTD - offset)
            const cycleReminderDates = config.offsets.map((off) => moment(cyclePtd).subtract(off, "days"));

            // Check if reminder date matches any offset in this cycle
            const matchesCycle = cycleReminderDates.some((rd) => rd.isSame(reminderMoment, "day"));

            if (matchesCycle) {
                // Find the next reminder in this cycle (if any)
                // Order: T-15 is sent first (15 days before), then T-7 (7 days before)
                // So if we sent T-15 (offset 15), next is T-7 (offset 7, smaller number)
                const sortedOffsets = [...config.offsets].sort((a, b) => b - a); // Sort descending (15, 7)
                const currentIndex = sortedOffsets.indexOf(offset);

                if (currentIndex < sortedOffsets.length - 1) {
                    // There's another reminder in this cycle (with smaller offset, sent later)
                    const nextOffset = sortedOffsets[currentIndex + 1];
                    return moment(cyclePtd).subtract(nextOffset, "days").toDate();
                } else {
                    // All reminders in this cycle are done, move to next cycle
                    this.advanceByFrequency(cyclePtd, frequency);
                    // Return first reminder date of next cycle (T-15, which is earlier)
                    const firstOffset = sortedOffsets[0]; // T-15
                    return moment(cyclePtd).subtract(firstOffset, "days").toDate();
                }
            }

            // Move to next cycle
            this.advanceByFrequency(cyclePtd, frequency);
            iterations++;
        }

        // Fallback: next day
        return moment(reminderDate).add(1, "day").toDate();
    }

    /**
     * Get the earliest upcoming reminder date across all offsets.
     * Used when no reminders are due today - advance next_eligible_date so doc is re-selected on that day.
     */
    private getEarliestUpcomingReminderDate(doc: any, today: string): string | null {
        const config = this.getFrequencyConfig(doc.frequency);
        if (!config || moment(doc.expired_on).isBefore(today)) return null;

        let earliest: moment.Moment | null = null;
        for (const offset of config.offsets) {
            const nextReminderDate = this.findNextReminderDate(
                doc.last_payment_till_date,
                doc.frequency,
                offset,
                today,
                doc.expired_on,
            );
            if (nextReminderDate && nextReminderDate.isAfter(today, "day")) {
                if (!earliest || nextReminderDate.isBefore(earliest)) {
                    earliest = nextReminderDate;
                }
            }
        }
        return earliest ? earliest.format("YYYY-MM-DD") : null;
    }

    /**
     * Get next cycle eligible date when no reminders to send (advance doc so it is not reselected every run)
     */
    private getNextCycleEligibleDate(doc: any, today: string): string | null {
        const config = this.getFrequencyConfig(doc.frequency);
        if (!config) return null;
        const ptdMoment = moment(doc.last_payment_till_date).startOf("day");
        const nextPtd = this.advanceByFrequency(ptdMoment.clone(), doc.frequency);
        const nextStr = nextPtd.format("YYYY-MM-DD");
        if (moment(nextStr).isAfter(doc.expired_on)) return null;
        return nextStr;
    }

    /**
     * Advance a moment by one cycle based on frequency.
     * Use endOf("month") only when day is 30th or 31st (to handle 30→31, 31→28/29 overflow).
     * For other dates, advance by period only so anniversary stays aligned (e.g. Mar 22 → Mar 22).
     */
    private advanceByFrequency(momentObj, frequency: string) {
        const dayOfMonth = momentObj.date();
        const useEndOfMonth = dayOfMonth >= 30; // 30th or 31st

        switch (frequency) {
            case ReminderFrequency.MONTHLY:
                momentObj.add(1, "month");
                break;
            case ReminderFrequency.QUARTERLY:
                momentObj.add(3, "months");
                break;
            case ReminderFrequency.HALF_YEARLY:
                momentObj.add(6, "months");
                break;
            case ReminderFrequency.YEARLY:
                momentObj.add(1, "year");
                break;
            default:
                momentObj.add(1, "month");
        }

        return useEndOfMonth ? momentObj.endOf("month") : momentObj;
    }

    /**
     * Get frequency configuration with offsets (from Constants.LIFE_INSURANCE_FREQUENCY)
     */
    private getFrequencyConfig(frequency: string): { offsets: number[] } | null {
        const offsets = Constants.LIFE_INSURANCE_FREQUENCY[frequency];
        return offsets ? { offsets } : null;
    }

    /**
     * Send communication (SMS, WhatsApp, Email)
     */
    private async sendCommunication(doc: any, reminderType: string) {
        try {
            const metadata = doc.metadata || {};

            if (!metadata.email) {
                throw new Error("No communication channel available (email missing)");
            }
            await this.sendEmailCommunication(doc, reminderType);
            return true;
        } catch (error) {
            this.logger.error("ReminderCommunicationCronService ~ sendCommunication ~ Error:", error);
            throw error;
        }
    }

    private async sendEmailCommunication(doc: any, reminderType: string) {
        try {
            const metadata = doc.metadata || {};

            const paymentLink = await this.generateUtmTrackedPaymentLink(metadata, doc.ticket_id, reminderType);

            const lastPaymentTillDate = metadata.last_payment_till_date || doc.last_payment_till_date;
            const today = moment().startOf("day").format("YYYY-MM-DD");
            const assumedNextPaymentDate = this.calculateNextPaymentTillDate(lastPaymentTillDate, doc.frequency, today);

            const templateVariables = {
                cust_name: metadata.customer_name || "",
                insurer_name: metadata.insurer_name || "",
                plan_name: metadata.plan_name || "",
                amount: metadata.amount || "",
                exp_date: moment(assumedNextPaymentDate, "YYYY-MM-DD").format("DD MMM YYYY"),
                Payment_Link: paymentLink,
            };

            const emailCommData: IEmailCommunicationInterface = {
                template_name: "LIFE_RENEWAL_INS",
                template_variable: JSON.stringify(templateVariables),
                to: JSON.stringify({
                    [metadata.email]: metadata.customer_name,
                }),
                reference_type: "life_insurance",
                reference_id: String(doc.ticket_id),
            };

            const response = await this.communicationService.sendEmailCommunication(
                "lifeInsurancePaymentReminder",
                { data: emailCommData },
                String(doc.ticket_id),
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                this.logger.info(
                    `ReminderCommunicationCronService ~ Email sent successfully for ticket_id: ${doc.ticket_id}`,
                );
                return Promise.resolve();
            }

            throw new Error(`Email sending failed: ${JSON.stringify(response)}`);
        } catch (error) {
            this.logger.error(
                `ReminderCommunicationCronService ~ sendEmailCommunication ~ Error for ticket_id ${doc.ticket_id}:`,
                error,
            );
            throw error;
        }
    }

    /**
     * Generate UTM tracked payment link
     */
    private async generateUtmTrackedPaymentLink(
        metadata: any,
        ticketId: number,
        reminderType: string,
    ): Promise<string> {
        try {
            const basePaymentUrl = await this.getBasePaymentUrl(metadata.insurer_id);
            if (!basePaymentUrl) {
                throw new Error("Base payment URL not found");
            }
            const utmCustomParams = {
                utm_term: reminderType, // e.g., "T-7" or "T-15"
            };

            const utmData = await this.utmTrackerService.generateUtmLink(
                basePaymentUrl,
                metadata.middleware_id,
                ticketId,
                "life_nudges", // utm_campaign
                "email", // utm_source
                "life_nudges", // utm_medium
                utmCustomParams,
            );

            this.logger.debug(
                `ReminderCommunicationCronService ~ generateUtmTrackedPaymentLink ~ Generated UTM link for ticket_id: ${ticketId}`,
                {
                    trackingId: utmData.trackingId,
                    shortnedUrl: utmData.shortnedUrl,
                },
            );

            return utmData.shortnedUrl || basePaymentUrl;
        } catch (error) {
            this.logger.error(
                `ReminderCommunicationCronService ~ generateUtmTrackedPaymentLink ~ Error for ticket_id ${ticketId}:`,
                error,
            );
        }
    }

    /**
     * Calculate next payment_till_date based on frequency
     * Returns the assumed payment_till_date if customer continues payment
     * Finds the next payment date that is >= today
     */
    private calculateNextPaymentTillDate(lastPaymentTillDate: string, frequency: string, today: string): string {
        const lastPtdMoment = moment(lastPaymentTillDate).startOf("day");
        const nextPaymentDate = lastPtdMoment;
        const maxIterations = 100;
        let iterations = 0;

        while (iterations < maxIterations) {
            if (nextPaymentDate.isSameOrAfter(today, "day")) {
                return nextPaymentDate.format("YYYY-MM-DD");
            }

            this.advanceByFrequency(nextPaymentDate, frequency);
            iterations++;
        }

        return nextPaymentDate.format("YYYY-MM-DD");
    }

    private async getBasePaymentUrl(insurerId: string | number): Promise<string> {
        try {
            const findCondition = {
                config_name: Constants.DB_CONFIG_KEYS.LIFE_INSURANCE_PAYMENT_URL,
            };
            const config = await this.configRepository.find(findCondition);
            if (config && config.length > 0 && config[0].config_value) {
                const insurerIdKey = String(insurerId);
                const paymentUrl = config[0].config_value[insurerIdKey];
                if (paymentUrl) {
                    return paymentUrl;
                }
            }
            throw new Error(`Base payment URL not found for insurer_id: ${insurerId}`);
        } catch (error) {
            this.logger.error(
                `ReminderCommunicationCronService ~ getBasePaymentUrl ~ Error for insurer_id ${insurerId}:`,
                error,
            );
            throw error;
        }
    }
}
