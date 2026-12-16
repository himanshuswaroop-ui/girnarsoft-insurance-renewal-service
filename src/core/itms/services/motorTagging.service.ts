import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import moment = require("moment-timezone");
import { Repository } from "typeorm";
import { Logger } from "winston";
import { TblReportEvents } from "src/sql/entities/TblReportEvents";
import { TblTicketInsuranceUcd } from "src/sql/entities/TblTicketInsuranceUcd";
import { MotorTaggingReconQueryDto } from "../dto/motorTagging.dto";
import { MotorTaggingEventReconLeadRepository } from "../repositories/motorTaggingEventReconLead.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

interface MotorTaggingReconDateRange {
    runDate: string;
    targetStart: string;
    targetEnd: string;
}

interface MotorTaggingReconRow {
    ticketId: string;
    policyId: string;
    postPolicyId: string;
    bookingDate: Date;
    updatedTimestamp: string;
    triggerUpdatedAt: Date;
}

@Injectable()
export class MotorTaggingService {
    private readonly timezone = "Asia/Kolkata";
    private readonly bulkWriteChunkSize = 500;

    constructor(
        @InjectRepository(TblTicketInsuranceUcd)
        private readonly tblTicketInsuranceUcdRepository: Repository<TblTicketInsuranceUcd>,
        @InjectRepository(TblReportEvents)
        private readonly tblReportEventsRepository: Repository<TblReportEvents>,
        private readonly motorTaggingEventReconLeadRepository: MotorTaggingEventReconLeadRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async reconcileMissingReportEvents(query: MotorTaggingReconQueryDto = {}) {
        const dateRange = this.getDateRange(query.date);

        this.logger.info("MotorTaggingService ~ reconcileMissingReportEvents ~ Started", {
            runDate: dateRange.runDate,
            targetStart: dateRange.targetStart,
            targetEnd: dateRange.targetEnd,
        });

        try {
            const rows = await this.fetchMissingReportEventRows(dateRange);

            this.logger.info("MotorTaggingService ~ reconcileMissingReportEvents ~ Fetched rows", {
                runDate: dateRange.runDate,
                totalFetched: rows.length,
            });

            const insertResult = await this.insertReconRows(rows, dateRange.runDate);

            this.logger.info("MotorTaggingService ~ reconcileMissingReportEvents ~ Completed", {
                runDate: dateRange.runDate,
                fetched: rows.length,
                inserted: insertResult.inserted,
                failed: insertResult.failed,
            });

            return {
                success: true,
                runDate: dateRange.runDate,
                dateRange: {
                    start: dateRange.targetStart,
                    end: dateRange.targetEnd,
                    timezone: this.timezone,
                },
                fetched: rows.length,
                inserted: insertResult.inserted,
                failed: insertResult.failed,
            };
        } catch (error) {
            this.logger.error("MotorTaggingService ~ reconcileMissingReportEvents ~ Failed", {
                runDate: dateRange.runDate,
                targetStart: dateRange.targetStart,
                targetEnd: dateRange.targetEnd,
                error,
            });
             if (error.code && error.message) {
                           return Promise.reject(error);
                       }
                       return Promise.reject(
                           ResponseFormatter.getFormattedError("MTS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
                       );
        }
    }

    getDateRange(date?: string): MotorTaggingReconDateRange {
        const runDate = date || moment.tz(this.timezone).subtract(1, "day").format("YYYY-MM-DD");
        const targetDate = moment.tz(runDate, "YYYY-MM-DD", true, this.timezone);

        if (!targetDate.isValid() || targetDate.format("YYYY-MM-DD") !== runDate) {
            throw new BadRequestException("date must be a valid YYYY-MM-DD date");
        }

        return {
            runDate,
            targetStart: targetDate.clone().startOf("day").format("YYYY-MM-DD HH:mm:ss"),
            targetEnd: targetDate.clone().add(1, "day").startOf("day").format("YYYY-MM-DD HH:mm:ss"),
        };
    }

    private async fetchMissingReportEventRows(dateRange: MotorTaggingReconDateRange): Promise<MotorTaggingReconRow[]> {
        const reportEventsSubQuery = this.tblReportEventsRepository
            .createQueryBuilder("re")
            .select("1")
            .where("re.ticket_id = u.ticket_id")
            .getQuery();

        return this.tblTicketInsuranceUcdRepository
            .createQueryBuilder("u")
            .select("CAST(u.ticket_id AS CHAR)", "ticketId")
            .addSelect("CAST(u.policy_id AS CHAR)", "policyId")
            .addSelect("CAST(u.post_policy_id AS CHAR)", "postPolicyId")
            .addSelect("u.booking_date", "bookingDate")
            .addSelect("CAST(u.updated_timestamp AS CHAR)", "updatedTimestamp")
            .addSelect("FROM_UNIXTIME(LEFT(u.updated_timestamp, 10))", "triggerUpdatedAt")
            .where("u.pre_policy_id IS NOT NULL")
            .andWhere("u.booking_date >= :targetStart", { targetStart: dateRange.targetStart })
            .andWhere("u.booking_date < :targetEnd", { targetEnd: dateRange.targetEnd })
            .andWhere(`NOT EXISTS (${reportEventsSubQuery})`)
            .getRawMany();
    }

    private async insertReconRows(rows: MotorTaggingReconRow[], runDate: string) {
        const result = {
            inserted: 0,
            failed: 0,
        };

        if (!rows.length) {
            this.logger.info("MotorTaggingService ~ insertReconRows ~ No rows to insert", { runDate });
            return result;
        }

        const operations = rows.map((row) => {
            const document = this.mapReconRowToDocument(row, runDate);

            return {
                insertOne: {
                    document,
                },
            };
        });

        const chunks = this.chunkArray(operations, this.bulkWriteChunkSize);

        for (let index = 0; index < chunks.length; index++) {
            const chunk = chunks[index];

            try {
                const bulkResult: any = await this.motorTaggingEventReconLeadRepository.bulkWrite(chunk);
                const inserted = this.getInsertedCount(bulkResult);
                result.inserted += inserted;

                this.logger.info("MotorTaggingService ~ insertReconRows ~ Chunk inserted", {
                    runDate,
                    chunkIndex: index + 1,
                    chunkSize: chunk.length,
                    inserted,
                });
            } catch (error) {
                const failedCount = error?.writeErrors?.length || chunk.length;
                result.failed += failedCount;

                this.logger.error("MotorTaggingService ~ insertReconRows ~ Chunk failed", {
                    runDate,
                    chunkIndex: index + 1,
                    chunkSize: chunk.length,
                    failed: failedCount,
                    error,
                });
            }
        }

        return result;
    }

    private mapReconRowToDocument(row: MotorTaggingReconRow, runDate: string) {
        return {
            ticketId: this.toStringValue(row.ticketId),
            policyId: this.toStringValue(row.policyId),
            postPolicyId: this.toStringValue(row.postPolicyId),
            bookingDate: row.bookingDate || null,
            updatedTimestamp: this.toStringValue(row.updatedTimestamp),
            triggerUpdatedAt: row.triggerUpdatedAt || null,
            runDate,
        };
    }

    private toStringValue(value: unknown): string {
        return value === null || value === undefined ? "" : String(value);
    }

    private getInsertedCount(bulkResult: any): number {
        return bulkResult?.insertedCount || bulkResult?.nInserted || 0;
    }

    private chunkArray<T>(items: T[], chunkSize: number): T[][] {
        const chunks: T[][] = [];

        for (let index = 0; index < items.length; index += chunkSize) {
            chunks.push(items.slice(index, index + chunkSize));
        }

        return chunks;
    }
}
