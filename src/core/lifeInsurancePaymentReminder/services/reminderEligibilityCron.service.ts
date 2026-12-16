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
export class ReminderEligibilityCronService {
    constructor(
        @InjectConnection()
        private readonly itmsConnection: Connection,
        private readonly reminderRepository: LifeInsurancePaymentReminderRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    /**
     * Cron A - Eligibility / New Reminder Creator
     * Detects tickets that have entered the reminder window and creates ACTIVE reminder documents
     */
    async getEligibleTickets(isRbRequest?: number) {
        try {
            this.logger.info("ReminderEligibilityCronService ~ processEligibilityCron ~ Started");

            // Fetch tickets that are overdue or due within the next 30 days
            const overdueTickets = await this.fetchEligibleTickets(isRbRequest);

            this.logger.info(`ReminderEligibilityCronService ~ Found ${overdueTickets.length} overdue tickets`);

            if (overdueTickets.length === 0) {
                this.logger.info("ReminderEligibilityCronService ~ No overdue tickets found, skipping");
                return Promise.resolve({
                    success: true,
                    created: 0,
                    skipped: 0,
                    total: 0,
                });
            }

            let createdCount = 0;
            let skippedCount = 0;
            const remindersToCreate = [];

            const ticketIds = overdueTickets.map((t) => Number(t.ticketId));
            const existingActiveTicketIds = await this.reminderRepository.findActiveTicketIds(ticketIds);
            const existingSet = new Set(existingActiveTicketIds.map((id) => Number(id)));

            for (const ticket of overdueTickets) {
                try {
                    if (existingSet.has(Number(ticket.ticketId))) {
                        skippedCount++;
                        continue;
                    }

                    const paymentTillDate = String(moment(ticket.paymentTillDate).format("YYYY-MM-DD"));
                    const initialEligibleDate = this.getInitialEligibleDate(paymentTillDate, ticket.frequency);

                    const metadata: any = {
                        customer_name: ticket.customerName || null,
                        email: ticket.email || null,
                        policy_number: ticket.policyNumber || null,
                        last_payment_till_date: paymentTillDate,
                        next_eligible_date: initialEligibleDate,
                        insurer_name: ticket.insurerName || null,
                        plan_name: ticket.planName || null,
                        amount: ticket.amount || null,
                        middleware_id: ticket.middelwareId || null,
                        insurer_id: ticket.insurerId || null,
                        is_rb_request: ticket.isRbRequest ?? null,
                    };

                    remindersToCreate.push({
                        ticket_id: ticket.ticketId,
                        last_payment_till_date: paymentTillDate,
                        frequency: ticket.frequency,
                        status: ReminderStatus.ACTIVE,
                        next_eligible_date: initialEligibleDate,
                        reminders_sent: [],
                        expired_on: String(moment(paymentTillDate).add(365, "days").format("YYYY-MM-DD")),
                        metadata: metadata,
                    });
                } catch (error) {
                    skippedCount++;
                    this.logger.error(
                        `ReminderEligibilityCronService ~ Error processing ticket ${ticket.ticketId}:`,
                        error,
                    );
                }
            }

            if (remindersToCreate.length > 0) {
                await this.reminderRepository.insertMany(remindersToCreate);
                createdCount = remindersToCreate.length;
                this.logger.info(`ReminderEligibilityCronService ~ Created ${createdCount} reminders via insertMany`);
            }

            this.logger.info(
                `ReminderEligibilityCronService ~ Completed. Created: ${createdCount}, Skipped: ${skippedCount}`,
            );

            return Promise.resolve({
                success: true,
                created: createdCount,
                skipped: skippedCount,
                total: overdueTickets.length,
            });
        } catch (error) {
            this.logger.error("ReminderEligibilityCronService ~ processEligibilityCron ~ Error:", error);
            throw error;
        }
    }

    /**
     * Fetch tickets from ITMS MySQL database that are already overdue
     * or will become due within the next 30 days.
     * Fetches only the latest record for each ticket_id where payment_till_date is present
     * Includes latest tbl_ins_life_tickets data per ticket for metadata
     */
    private async fetchEligibleTickets(isRbRequest?: number) {
        try {
            const shouldFilterRbRequest = Number(isRbRequest) === 1;
            const rbRequestFilter = shouldFilterRbRequest
                ? "AND flags.is_rb_request = 1"
                : "AND (flags.is_rb_request IS NULL OR flags.is_rb_request != 1)";

            const query = `SELECT
                    lpr.ticket_id,
                    lpr.payment_till_date,
                    lpr.premium_frequency AS frequency,
                    lpr.collected_amount AS amount,
                    t.first_name,
                    t.last_name,
                    t.mobile,
                    t.email_id,
                    t.ticket_id AS ticket_id_str,
                    life.insurer_name AS life_insurer_name,
                    life.plan_name AS life_plan_name,
                    life.middelware_id AS life_middelware_id,
                    life.policy_number AS life_policy_number,
                    life.insurer_id AS life_insurer_id,
                    flags.is_rb_request AS is_rb_request
                FROM (
                    SELECT *,
                        ROW_NUMBER() OVER (
                            PARTITION BY ticket_id 
                            ORDER BY payment_till_date DESC
                        ) AS rn
                    FROM tbl_ins_life_tickets_payment_reminder
                    WHERE payment_till_date IS NOT NULL
                ) lpr
                LEFT JOIN tbl_tickets t ON t.id = lpr.ticket_id
                LEFT JOIN tbl_ins_life_tickets life ON life.ticket_id = lpr.ticket_id
                LEFT JOIN tbl_ins_life_flags flags ON flags.ticket_id = lpr.ticket_id
                WHERE lpr.rn = 1
                AND t.status = 749 
                AND life.policy_number IS NOT NULL 
                AND life.policy_number NOT REGEXP '-A+$' 
                AND lpr.payment_till_date >= CURDATE() - INTERVAL 1 YEAR
                AND lpr.payment_till_date <= CURDATE() + INTERVAL 30 DAY
                AND lpr.premium_frequency IS NOT NULL
                AND lpr.premium_frequency != ''
                AND lpr.collected_amount IS NOT NULL
                ${rbRequestFilter}
                ORDER BY lpr.payment_till_date ASC;
                `;

            const result = await this.itmsConnection.query(query);

            return result.map((row: any) => ({
                ticketId: row.ticket_id,
                paymentTillDate: row.payment_till_date,
                frequency: row.frequency,
                amount: row.amount,
                customerName: row.first_name && row.last_name ? `${row.first_name} ${row.last_name}`.trim() : null,
                mobileNumber: row.mobile,
                email: row.email_id,
                insurerName: row.life_insurer_name,
                planName: row.life_plan_name,
                middelwareId: row.life_middelware_id,
                policyNumber: row.life_policy_number,
                insurerId: row.life_insurer_id,
                isRbRequest: row.is_rb_request,
            }));
        } catch (error) {
            this.logger.error("ReminderEligibilityCronService ~ fetchEligibleTickets ~ Error:", error);
            throw error;
        }
    }

    /**
     * Initialize next_eligible_date from the earliest reminder offset for the frequency
     * so the first cycle can send T-30/T-15/T-7/T-0 at the right time.
     */
    private getInitialEligibleDate(paymentTillDate: string, frequency: string): string {
        const offsets = Constants.LIFE_INSURANCE_FREQUENCY[frequency] || [0];
        const earliestOffset = Math.max(...offsets);
        return moment(paymentTillDate).subtract(earliestOffset, "days").format("YYYY-MM-DD");
    }
}
