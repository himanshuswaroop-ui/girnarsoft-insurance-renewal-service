import { Inject, Injectable } from "@nestjs/common";
import { InjectConnection } from "@nestjs/typeorm";
import { Connection } from "typeorm";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import moment = require("moment-timezone");
import { Constants } from "src/config/constants/constants";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { MotorLeadReconRepository } from "../repositories/motorLeadRecon.repository";
import { MOTOR_LEAD_RECON } from "../constants/motorLeadRecon.constants";
import { ConfigRepository } from "../../common/repositories/config.repository";
import ItmsPmsAPIService from "../../common/services/itmsPmsAPI.service";
import SlackNotify from "../../common/services/slackNotify.service";

const RECON = MOTOR_LEAD_RECON;

interface IReconLead {
    ticketId: number;
    policyId: number;
}

interface IReconWindow {
    configName: string;
    startDate: string;
    endDate: string;
    nextStartDate: string;
}

/**
 * Finds motor leads that ITMS marks as pushed (add_lead_to_lms / is_od_lead_pushed_to_lmw = 1)
 * but which never reached motor_leads, and repushes them through the PMS lead push API.
 */
@Injectable()
export class MotorLeadReconService {
    constructor(
        @InjectConnection()
        private readonly itmsConnection: Connection,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly motorLeadReconRepository: MotorLeadReconRepository,
        private readonly configRepository: ConfigRepository,
        private readonly itmsPmsAPIService: ItmsPmsAPIService,
        private readonly slackNotifyService: SlackNotify,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    /**
     * Checks one sliding window of pushed leads against motor_leads, records the missing ones and
     * resolves recon rows whose lead has since arrived. The window moves forward on every run.
     */
    async detectMissingLeads(type: string) {
        try {
            const window = await this.getReconWindow(type);
            const leads = await this.fetchPushedLeads(type, window.startDate, window.endDate);
            this.logger.info("MotorLeadReconService ~ detectMissingLeads ~ fetched", {
                type,
                startDate: window.startDate,
                endDate: window.endDate,
                count: leads.length,
            });

            let missingCount = 0;
            let newlyDetectedCount = 0;
            let resolvedCount = 0;
            for (let i = 0; i < leads.length; i += RECON.MONGO_BATCH_SIZE) {
                const batch = leads.slice(i, i + RECON.MONGO_BATCH_SIZE);
                const existingIds: number[] = await this.motorLeadRepository.distinct("itms_ticket_id", {
                    itms_ticket_id: { $in: batch.map((lead) => lead.policyId) },
                });
                const existingSet = new Set(existingIds.map((id) => Number(id)));
                const missingLeads = batch.filter((lead) => !existingSet.has(lead.policyId));
                const now = new Date();

                const operations: any[] = missingLeads.map((lead) => ({
                    updateOne: {
                        filter: { policy_id: lead.policyId, lead_push_type: type },
                        update: {
                            $setOnInsert: {
                                ticket_id: lead.ticketId,
                                status: RECON.STATUS.DETECTED,
                                attempts: 0,
                                first_detected_at: now,
                            },
                        },
                        upsert: true,
                    },
                }));
                if (existingSet.size) {
                    operations.push({
                        updateMany: {
                            filter: {
                                policy_id: { $in: Array.from(existingSet) },
                                lead_push_type: type,
                                status: { $in: [RECON.STATUS.DETECTED, RECON.STATUS.PUSHED] },
                            },
                            update: { $set: { status: RECON.STATUS.RESOLVED, resolved_at: now } },
                        },
                    });
                }
                const result: any = await this.motorLeadReconRepository.bulkWrite(operations);
                missingCount += missingLeads.length;
                newlyDetectedCount += result?.upsertedCount || 0;
                resolvedCount += result?.modifiedCount || 0;
            }

            await this.configRepository.upsertByName(window.configName, { start_date: window.nextStartDate });

            const summary = {
                type,
                startDate: window.startDate,
                endDate: window.endDate,
                nextStartDate: window.nextStartDate,
                pushedInItms: leads.length,
                missingInMotorLeads: missingCount,
                newlyDetected: newlyDetectedCount,
                resolved: resolvedCount,
            };
            this.logger.info("MotorLeadReconService ~ detectMissingLeads ~ summary", summary);
            return Promise.resolve(summary);
        } catch (err) {
            this.logger.error("MotorLeadReconService ~ detectMissingLeads ~ err:", err);
            return Promise.reject(err);
        }
    }

    /**
     * Repushes recon rows that are past the grace period. Rows whose lead has arrived are resolved,
     * and rows that are still missing after MAX_ATTEMPTS pushes are marked FAILED with a Slack alert.
     * Rows are claimed one at a time (status IN_PROGRESS) so overlapping runs never pick the same row.
     */
    async repushMissingLeads(type: string, limit?: number) {
        try {
            const maxRows = limit || RECON.REPUSH_LIMIT;
            const summary = { type, picked: 0, pushed: 0, resolved: 0, skipped: 0, failed: 0, errors: 0 };
            for (let i = 0; i < maxRows; i++) {
                const row: any = await this.claimNextRow(type);
                if (!row) {
                    break;
                }
                summary.picked++;
                // status to put back when this attempt changes nothing; a row recovered from a stale claim restarts as DETECTED
                const releaseStatus = row.status === RECON.STATUS.PUSHED ? RECON.STATUS.PUSHED : RECON.STATUS.DETECTED;
                try {
                    const existingCount = await this.motorLeadRepository.countDocuments({
                        itms_ticket_id: row.policy_id,
                    });
                    if (existingCount > 0) {
                        await this.motorLeadReconRepository.updateById(row._id, {
                            $set: { status: RECON.STATUS.RESOLVED, resolved_at: new Date() },
                        });
                        summary.resolved++;
                        continue;
                    }

                    if (row.attempts >= RECON.MAX_ATTEMPTS) {
                        await this.motorLeadReconRepository.updateById(row._id, {
                            $set: { status: RECON.STATUS.FAILED },
                        });
                        await this.sendFailureAlert(row);
                        summary.failed++;
                        continue;
                    }

                    const outcome = await this.repushLead(row, type, releaseStatus);
                    if (outcome === RECON.STATUS.PUSHED) {
                        summary.pushed++;
                    } else if (outcome === RECON.STATUS.SKIPPED) {
                        summary.skipped++;
                    } else {
                        summary.errors++;
                    }
                } catch (err) {
                    this.logger.error("MotorLeadReconService ~ repushMissingLeads ~ row err:", {
                        policy_id: row.policy_id,
                        err,
                    });
                    summary.errors++;
                    // if this release also fails, the claim times out and the row is picked again
                    await this.motorLeadReconRepository
                        .updateById(row._id, { $set: { status: releaseStatus } })
                        .catch(() => null);
                }
            }

            this.logger.info("MotorLeadReconService ~ repushMissingLeads ~ summary", summary);
            return Promise.resolve(summary);
        } catch (err) {
            this.logger.error("MotorLeadReconService ~ repushMissingLeads ~ err:", err);
            return Promise.reject(err);
        }
    }

    // picks the oldest eligible row and marks it IN_PROGRESS in one atomic update; returns the row as it was before
    private async claimNextRow(type: string) {
        const graceCutoff = moment().subtract(RECON.GRACE_PERIOD_MINUTES, "minutes").toDate();
        const staleCutoff = moment().subtract(RECON.IN_PROGRESS_TIMEOUT_MINUTES, "minutes").toDate();
        return this.motorLeadReconRepository.claimOne(
            {
                lead_push_type: type,
                $or: [
                    {
                        status: { $in: [RECON.STATUS.DETECTED, RECON.STATUS.PUSHED] },
                        first_detected_at: { $lte: graceCutoff },
                        $or: [{ last_attempt_at: null }, { last_attempt_at: { $lte: graceCutoff } }],
                    },
                    // claimed by a run that died before releasing it
                    { status: RECON.STATUS.IN_PROGRESS, picked_at: { $lte: staleCutoff } },
                ],
            },
            { $set: { status: RECON.STATUS.IN_PROGRESS, picked_at: new Date() } },
            { first_detected_at: 1 },
        );
    }

    // returns PUSHED or SKIPPED for this attempt, or null when it failed (row goes back to releaseStatus and is retried)
    private async repushLead(row: any, type: string, releaseStatus: string): Promise<string | null> {
        const update: any = {
            attempts: (row.attempts || 0) + 1,
            last_attempt_at: new Date(),
        };
        let outcome: string | null = null;
        try {
            const response = await this.itmsPmsAPIService.pushMotorLeadForRecon(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                row.ticket_id,
                type === RECON.TYPES.OD,
                String(row.policy_id),
            );
            // PMS reports pushed leads by policy_id, not ticket_id
            const pushData = response?.data?.data;
            const successIds = (pushData?.success || []).map((id: any) => Number(id));
            const errorIds = (pushData?.error || []).map((id: any) => Number(id));
            if (successIds.includes(row.policy_id)) {
                outcome = RECON.STATUS.PUSHED;
            } else if (!successIds.length && !errorIds.length) {
                // lead is no longer eligible in ITMS (renewed, status changed, etc.)
                outcome = RECON.STATUS.SKIPPED;
            }
            update.last_response = { meta: response?.meta, data: pushData };
        } catch (err) {
            update.last_response = { error: err?.message || JSON.stringify(err) };
        }
        update.status = outcome || releaseStatus;
        await this.motorLeadReconRepository.updateById(row._id, { $set: update });
        return outcome;
    }

    private async getReconWindow(type: string): Promise<IReconWindow> {
        const configName = RECON.CURSOR_CONFIG_NAME[type];
        const today = moment.tz(RECON.TIMEZONE).startOf("day");
        const horizonEnd = today.clone().add(RECON.HORIZON_DAYS, "days");

        const configs: any[] = await this.configRepository.find({ config_name: configName });
        const savedStartDate = configs?.[0]?.config_value?.start_date;
        let start = savedStartDate ? moment.tz(savedStartDate, "YYYY-MM-DD", RECON.TIMEZONE) : today.clone();
        // restart the cycle from today when the saved cursor is stale, invalid or past the horizon
        if (!start.isValid() || start.isBefore(today) || !start.isBefore(horizonEnd)) {
            start = today.clone();
        }
        const end = moment.min(start.clone().add(RECON.WINDOW_DAYS, "days"), horizonEnd);
        const nextStart = end.isBefore(horizonEnd) ? end : today;

        return {
            configName,
            startDate: start.format("YYYY-MM-DD"),
            endDate: end.format("YYYY-MM-DD"),
            nextStartDate: nextStart.format("YYYY-MM-DD"),
        };
    }

    private async fetchPushedLeads(type: string, startDate: string, endDate: string): Promise<IReconLead[]> {
        let query: string;
        let params: any[];
        if (type === RECON.TYPES.OD) {
            query = `
                SELECT ucd.ticket_id AS ticketId, ucd.policy_id AS policyId
                FROM tbl_ticket_insurance_ucd ucd
                INNER JOIN tbl_tickets t ON t.id = ucd.ticket_id
                LEFT JOIN tbl_ticket_flags ttf ON ttf.policy_id = ucd.policy_id
                WHERE t.status = ?
                    AND ucd.od_policy_end_date >= ?
                    AND ucd.od_policy_end_date < ?
                    AND ttf.is_od_lead_pushed_to_lmw = ?
                    AND ucd.add_lead_to_lms = ?
                    AND ucd.post_policy_id IS NULL`;
            params = [
                RECON.ITMS_BOOKED_STATUS,
                startDate,
                endDate,
                RECON.ITMS_LEAD_PUSH_FLAG.PUSHED,
                RECON.ITMS_LEAD_PUSH_FLAG.NOT_PICKED,
            ];
        } else {
            query = `
                SELECT ucd.ticket_id AS ticketId, ucd.policy_id AS policyId
                FROM tbl_ticket_insurance_ucd ucd
                INNER JOIN tbl_tickets t ON t.id = ucd.ticket_id
                WHERE t.status = ?
                    AND ucd.tp_policy_end_date >= ?
                    AND ucd.tp_policy_end_date < ?
                    AND ucd.add_lead_to_lms = ?
                    AND ucd.post_policy_id IS NULL`;
            params = [RECON.ITMS_BOOKED_STATUS, startDate, endDate, RECON.ITMS_LEAD_PUSH_FLAG.PUSHED];
        }
        const rows: any[] = await this.itmsConnection.query(query, params);
        return rows
            .map((row) => ({ ticketId: Number(row.ticketId), policyId: Number(row.policyId) }))
            .filter((lead) => lead.ticketId && lead.policyId);
    }

    private async sendFailureAlert(row: any) {
        try {
            await this.slackNotifyService.sendSlackNotification({
                text:
                    "Motor renewal lead still missing in motor_leads after recon repush. Basic Info ``` " +
                    JSON.stringify({
                        ticket_id: row.ticket_id,
                        policy_id: row.policy_id,
                        lead_push_type: row.lead_push_type,
                        attempts: row.attempts,
                    }) +
                    " ``` ",
            });
        } catch (error) {
            this.logger.error("MotorLeadReconService ~ sendFailureAlert ~ error:", error);
        }
    }
}
