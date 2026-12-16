import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { Response } from "express";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import * as xlsx from "xlsx";
import * as fs from "fs-extra";
import path from "path";
import moment = require("moment-timezone");
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import documentServiceUpload from "src/lib/documentServiceUtility.lib";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import { HealthRenewalTaggingSheetRepository } from "../repositories/healthRenewalTaggingSheet.repository";
import { HealthRenewalTaggingSheetInfoRepository } from "../repositories/healthRenewalTaggingSheetInfo.repository";
import { HealthRenewalTaggingFailedRepository } from "../repositories/healthRenewalTaggingFailed.repository";
import { HealthRenewalTaggingFailedDownloadDto } from "../dto/healthRenewalTaggingFailedDownload.dto";
import { IHealthRenewalTaggingFailedDoc } from "../interfaces/healthRenewalTaggingFailed.interface";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import DocumentAPIService from "src/core/common/services/documentService.service";

@Injectable()
export class HealthRenewalTaggingService {
    private readonly docServiceBaseUrl = Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL;
    private readonly docServiceGetDocUrl = Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL;

    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly healthRenewalTaggingSheetRepository: HealthRenewalTaggingSheetRepository,
        private readonly healthRenewalTaggingSheetInfoRepository: HealthRenewalTaggingSheetInfoRepository,
        private readonly healthRenewalTaggingFailedRepository: HealthRenewalTaggingFailedRepository,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly itmsPmsAPIService: ItmsPmsAPIService,
        private readonly documentAPIService: DocumentAPIService,
    ) {}

    async uploadSheet(file: Express.Multer.File, user: string) {
        try {
            const totalRecords = await this.processAndSaveSheetData(file, user);
            const estimatedTime = this.calculateEstimatedProcessingTime(totalRecords);
            return { status: true, email: user, message: "uploaded successfully", estimatedTime };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTUS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async processAndSaveSheetData(file: Express.Multer.File, user: string): Promise<number> {
        try {
            if (!file) {
                throw ResponseFormatter.getFormattedError("HRTUS002", MessageConstants.FILE_NOT_FOUND);
            }

            const fileExtension = path.extname(file.originalname);
            if (![".xlsx", ".xls", ".csv"].includes(fileExtension)) {
                throw ResponseFormatter.getFormattedError("HRTUS003", MessageConstants.INCORRECT_FILE_FORMAT);
            }

            const totalRecords = await this.processDocument(file, user);
            return totalRecords;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTUS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        } finally {
            await this.deleteFile(file);
        }
    }

    private async deleteFile(file: Express.Multer.File) {
        try {
            await fs.promises.unlink(file.path);
        } catch (err) {
            console.warn("Failed to delete file:", file?.path, err.message);
        }
    }

    private async processDocument(file: Express.Multer.File, user: string): Promise<number> {
        try {
            const fileBuffer = await this.getFileBuffer(file.path);
            const sheetName = file.originalname;
            file.buffer = fileBuffer;

            const docId: string = await documentServiceUpload(file);

            const workbook = xlsx.read(fileBuffer, { type: "buffer" });
            const currentSheet = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[currentSheet];
            const sheetData: any[][] = xlsx.utils.sheet_to_json(worksheet, { header: 1 });

            const { data, immediatelyFailedCount } = this.prepareSheetInfoData(sheetData, sheetName, docId, user);

            if (data.length === 0) {
                throw ResponseFormatter.getFormattedError("HRTUS006", "Sheet has no data rows");
            }

            await this.healthRenewalTaggingSheetRepository.insertOne({
                sheet_name: sheetName,
                doc_id: docId,
                uploaded_by: user || "NA",
                total_records: data.length,
            });

            const chunkSize = Constants.HEALTH_RENEWAL_TAGGING_SHEET_SAVING_LIMIT;
            for (let i = 0; i < data.length; i += chunkSize) {
                try {
                    const chunk = data.slice(i, i + chunkSize);
                    await this.healthRenewalTaggingSheetInfoRepository.createMany(chunk);
                } catch (e) {
                    console.log("Error inserting chunk:", e);
                    continue;
                }
            }

            if (immediatelyFailedCount > 0) {
                const sheet = await this.healthRenewalTaggingSheetRepository.incrementProcessedRecords(
                    docId,
                    immediatelyFailedCount,
                );
                if (sheet && sheet.total_records > 0 && sheet.total_records === sheet.processed_records) {
                    await this.sendTaggingReportEmail(sheet, docId);
                }
            }

            return data.length;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTUS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareSheetInfoData(
        sheetData: any[][],
        sheetName: string,
        docId: string,
        user: string,
    ): { data: any[]; immediatelyFailedCount: number } {
        const data: any[] = [];
        let immediatelyFailedCount = 0;

        if (sheetData.length === 0) return { data, immediatelyFailedCount };

        const headers: string[] = (sheetData[0] as string[]).map((h) => String(h).trim());
        const rows = sheetData.slice(1);

        const requiredColumns = Constants.HEALTH_RENEWAL_TAGGING_SHEET_COLUMNS;
        const newItmsIdCol = requiredColumns[0]; // "New ITMS ID"
        const prevItmsIdCol = requiredColumns[1]; // "Previous ITMS ID"

        const newItmsIdx = headers.indexOf(newItmsIdCol);
        const prevItmsIdx = headers.indexOf(prevItmsIdCol);

        for (const row of rows) {
            const newItmsVal = newItmsIdx !== -1 ? row[newItmsIdx] : undefined;
            const prevItmsVal = prevItmsIdx !== -1 ? row[prevItmsIdx] : undefined;

            // Skip completely empty rows (both values absent) — avoids persisting blank trailing rows
            if ((newItmsVal === undefined || newItmsVal === "") && (prevItmsVal === undefined || prevItmsVal === "")) {
                continue;
            }

            const missingColumns: string[] = [];
            if (!newItmsVal && newItmsVal !== 0) missingColumns.push(newItmsIdCol);
            if (!prevItmsVal && prevItmsVal !== 0) missingColumns.push(prevItmsIdCol);

            if (missingColumns.length > 0) {
                immediatelyFailedCount++;
                data.push({
                    new_itms_ticket_id: newItmsVal || null,
                    previous_itms_ticket_id: prevItmsVal || null,
                    sheet_name: sheetName,
                    uploaded_by: user || "NA",
                    doc_id: docId,
                    status: Constants.HEALTH_RENEWAL_TAGGING_STATUS.FAILED,
                    retry: 3,
                    tagged_status: "Rejected",
                    rejection_reason: `Missing required column(s): ${missingColumns.join(", ")}`,
                });
            } else {
                data.push({
                    new_itms_ticket_id: Number(newItmsVal),
                    previous_itms_ticket_id: Number(prevItmsVal),
                    sheet_name: sheetName,
                    uploaded_by: user || "NA",
                    doc_id: docId,
                    status: Constants.HEALTH_RENEWAL_TAGGING_STATUS.NEW,
                    retry: 0,
                });
            }
        }

        return { data, immediatelyFailedCount };
    }

    private calculateEstimatedProcessingTime(totalRecords: number): { hours: number; minutes: number } {
        const batchSize = Constants.HEALTH_RENEWAL_TAGGING_CRON_BATCH_SIZE;
        const intervalMinutes = Constants.HEALTH_RENEWAL_TAGGING_CRON_INTERVAL_MINUTES;
        const totalMinutes = Math.ceil(totalRecords / batchSize) * intervalMinutes;
        return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
    }

    private async getFileBuffer(filePath: string): Promise<Buffer> {
        return new Promise((resolve, reject) => {
            fs.readFile(filePath, (err, data) => {
                if (err) reject(err);
                else resolve(data);
            });
        });
    }

    async downloadTaggingFailedLeads(query: HealthRenewalTaggingFailedDownloadDto, res: Response) {
        try {
            const endDate = query.endDate
                ? moment(query.endDate).endOf("day").toDate()
                : moment().endOf("day").toDate();
            const startDate = query.startDate
                ? moment(query.startDate).startOf("day").toDate()
                : moment().subtract(60, "days").startOf("day").toDate();

            const docs = await this.healthRenewalTaggingFailedRepository.findByDateRange(startDate, endDate);

            if (!docs || docs.length === 0) {
                return res.status(200).json({ status: false, message: "No data found for the given date range" });
            }

            const rows = docs.map((doc: any) => ({
                "New ITMS ID": doc.itms_ticket_id,
                "Policy Type": doc.policy_type || "",
                "New Insurer": doc.insurer_name || "",
                "Case Type": doc.case_type || "",
                "Policy Start Date": doc.policy_start_date || "",
                "Policy End Date": doc.policy_end_date || "",
                Tenure: doc.policy_tenure || "",
                "Booking Date": doc.booking_date || "",
                "Insertion Date": doc.createdAt ? moment(doc.createdAt).format("YYYY-MM-DD") : "",
                "Reason for Flagging": doc.failed_reason || "",
                "Policy Document Link": this.getPublicPolicyUrl(doc.policy_document_url),
                "Auto Retried": doc.is_repushed ? "Yes" : "No",
            }));

            const fileBuffer = await FileWriterUtilityService.generateXlsxFileAndReturnBuffer(rows);

            const fileName = `health_renewal_tagging_failed_${moment(startDate).format("YYYYMMDD")}_${moment(
                endDate,
            ).format("YYYYMMDD")}.xlsx`;
            res.set({
                "Content-Disposition": `attachment; filename="${fileName}"`,
                "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            });
            res.send(fileBuffer);
        } catch (err) {
            this.logger.error("HealthRenewalTaggingService ~ downloadTaggingFailedLeads ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTFD001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private getPublicPolicyUrl(url: string): string {
        if (!url) return "";
        if (url.includes("amazonaws.com")) {
            try {
                const urlObj = new URL(url);
                const objKey = urlObj.pathname.replace(/^\//, "");
                return `${Constants.ITMS_GET_OBJECT_URL}${objKey}`;
            } catch {
                return url;
            }
        }
        return url;
    }

    async processTaggingBatch(): Promise<{ processed: number; message: string }> {
        try {
            const batchSize = Constants.HEALTH_RENEWAL_TAGGING_CRON_BATCH_SIZE;
            const leads = await this.healthRenewalTaggingSheetInfoRepository.findEligibleAndMarkInProgress(batchSize);

            if (!leads.length) {
                return { processed: 0, message: "No eligible leads found" };
            }

            this.logger.info(`HealthRenewalTaggingService ~ processTaggingBatch ~ processing ${leads.length} leads`);

            for (const lead of leads) {
                await this.processSingleLead(lead);
            }

            return { processed: leads.length, message: "Batch processed successfully" };
        } catch (err) {
            this.logger.error("HealthRenewalTaggingService ~ processTaggingBatch ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTCB001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async processSingleLead(lead: any): Promise<void> {
        const update: any = {};
        let finalStatus: number;

        if (!lead.new_itms_ticket_id || !lead.previous_itms_ticket_id) {
            this.logger.warn(
                `HealthRenewalTaggingService ~ processSingleLead ~ missing ticket ids for lead ${lead._id}, skipping API call`,
            );
            finalStatus = Constants.HEALTH_RENEWAL_TAGGING_STATUS.SUCCESS;
            update.tagged_status = "Rejected";
            update.rejection_reason = "Missing new or previous ITMS ticket ID";
        } else {
            try {
                const apiResponse = await this.callManualTaggingAPI(
                    lead.new_itms_ticket_id,
                    lead.previous_itms_ticket_id,
                );
                const taggedResponse: boolean = apiResponse?.data?.tagged_response;
                const message: string = apiResponse?.data?.message || "";

                finalStatus = Constants.HEALTH_RENEWAL_TAGGING_STATUS.SUCCESS;
                update.Tagged_on = new Date();

                if (taggedResponse === true) {
                    update.tagged_status = "Tagged";
                    await this.updateFailedLeadIfExists(lead.new_itms_ticket_id);
                } else {
                    update.tagged_status = "Rejected";
                    update.rejection_reason = message;
                }
            } catch (err) {
                this.logger.error(
                    `HealthRenewalTaggingService ~ processSingleLead ~ API error for lead ${lead._id}:`,
                    err,
                );
                const newRetry = (lead.retry || 0) + 1;
                update.retry = newRetry;
                finalStatus =
                    newRetry >= 3
                        ? Constants.HEALTH_RENEWAL_TAGGING_STATUS.SUCCESS
                        : Constants.HEALTH_RENEWAL_TAGGING_STATUS.FAILED;
            }
        }

        update.status = finalStatus;
        await this.healthRenewalTaggingSheetInfoRepository.updateById(lead._id, update);
        await this.finalizeProcessedLead(lead.doc_id, finalStatus);
    }

    private async updateFailedLeadIfExists(newItmsTicketId: number): Promise<void> {
        try {
            const failedLead = await this.healthRenewalTaggingFailedRepository.findByItmsTicketId(newItmsTicketId);
            if (failedLead) {
                await this.healthRenewalTaggingFailedRepository.updateTaggedStatusByItmsId(newItmsTicketId, true);
            }
        } catch (e) {
            this.logger.warn(
                `HealthRenewalTaggingService ~ updateFailedLeadIfExists ~ failed to update failed lead for itms_id ${newItmsTicketId}:`,
                e,
            );
        }
    }

    private async finalizeProcessedLead(docId: string, finalStatus: number): Promise<void> {
        if (finalStatus !== Constants.HEALTH_RENEWAL_TAGGING_STATUS.SUCCESS) return;
        try {
            const sheet = await this.healthRenewalTaggingSheetRepository.incrementProcessedRecords(docId);
            if (sheet && sheet.total_records > 0 && sheet.total_records === sheet.processed_records) {
                await this.sendTaggingReportEmail(sheet, docId);
            }
        } catch (e) {
            this.logger.error(
                `HealthRenewalTaggingService ~ finalizeProcessedLead ~ error updating sheet for doc_id ${docId}:`,
                e,
            );
        }
    }

    private async callManualTaggingAPI(newItmsId: number, prevItmsId: number): Promise<any> {
        return this.itmsPmsAPIService.manualHealthTagging(newItmsId, prevItmsId, String(newItmsId));
    }

    // crons: retry auto tagging (via PMS) for failed leads, e.g. leads whose previous policy number was added
    // after booking. attempt = 0 picks leads > 48h old at repush_attempts = 0, attempt = 1 picks leads > 5 days old
    // at repush_attempts = 1. Each run pushes a lead once; a PMS error/timeout still consumes the attempt.
    async repushFailedTaggingBatch(attempt: number): Promise<{
        attempt: number;
        processed: number;
        linked: number;
        stillFailed: number;
        errored: number;
        message: string;
    }> {
        try {
            const delayHours = Constants.HEALTH_RENEWAL_TAGGING_REPUSH_DELAY_HOURS_BY_ATTEMPT[attempt];
            if (delayHours === undefined) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "HRTRB003",
                        `Invalid repush attempt ${attempt}`,
                        JSON.stringify({ attempt }),
                    ),
                );
            }
            const cutoff = moment().subtract(delayHours, "hours").toDate();
            const docs = await this.healthRenewalTaggingFailedRepository.findEligibleForRepushAndClaim(
                cutoff,
                Constants.HEALTH_RENEWAL_TAGGING_REPUSH_BATCH_SIZE,
                attempt,
            );

            const summary = { attempt, processed: docs.length, linked: 0, stillFailed: 0, errored: 0 };
            if (!docs.length) {
                return { ...summary, message: "No eligible failed leads found" };
            }

            this.logger.info(
                `HealthRenewalTaggingService ~ repushFailedTaggingBatch ~ attempt ${attempt} ~ repushing ${docs.length} leads`,
            );

            for (const doc of docs) {
                const outcome = await this.repushSingleFailedLead(doc);
                summary[outcome]++;
            }

            this.logger.info("HealthRenewalTaggingService ~ repushFailedTaggingBatch ~ summary:", summary);
            return { ...summary, message: "Repush batch processed successfully" };
        } catch (err) {
            this.logger.error("HealthRenewalTaggingService ~ repushFailedTaggingBatch ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTRB002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async repushSingleFailedLead(
        doc: IHealthRenewalTaggingFailedDoc,
    ): Promise<"linked" | "stillFailed" | "errored"> {
        try {
            const apiResponse = await this.itmsPmsAPIService.healthTaggingUpdate(doc.itms_ticket_id);
            const data = apiResponse?.data;
            if (apiResponse?.meta?.statusCode !== HttpStatus.OK || !data) {
                throw new Error(`PMS error response: ${JSON.stringify(apiResponse?.meta || apiResponse)}`);
            }

            // PMS returns the tagging result per ticket; a ticket that threw is only listed in errors
            const result = data.tickets?.[0];
            if (Number(result?.renewalTagging) === 1) {
                await this.healthRenewalTaggingFailedRepository.updateRepushResultById(doc._id, {
                    tagged_status: true,
                    repushed_at: new Date(),
                    repush_response: `Linked with previous ticket ${result.previousTicketId}`,
                });
                return "linked";
            }

            // Still failed (PMS re-publishes to the failed queue; the consumer skips it as a duplicate),
            // or nothing processed: ticket no longer in failed state or outside the booking window
            await this.healthRenewalTaggingFailedRepository.updateRepushResultById(doc._id, {
                repushed_at: new Date(),
                repush_response: result?.message || data.errors?.[0]?.error || data.message || "",
            });
            return "stillFailed";
        } catch (err) {
            this.logger.error(
                `HealthRenewalTaggingService ~ repushSingleFailedLead ~ err for itms_id ${doc.itms_ticket_id} (attempt ${doc.repush_attempts}):`,
                err,
            );
            // No retry within a run: the attempt was consumed at claim time, the lead stays failed
            // (tagged_status = false) and only the next attempt's cron (if any) picks it again
            try {
                await this.healthRenewalTaggingFailedRepository.updateRepushResultById(doc._id, {
                    repushed_at: new Date(),
                    repush_response: `Repush API error: ${err?.message || JSON.stringify(err)}`,
                });
            } catch (e) {
                this.logger.error(
                    `HealthRenewalTaggingService ~ repushSingleFailedLead ~ failed to save result for itms_id ${doc.itms_ticket_id}:`,
                    e,
                );
            }
            return "errored";
        }
    }

    private async sendTaggingReportEmail(sheet: any, docId: string): Promise<void> {
        try {
            const allLeads = await this.healthRenewalTaggingSheetInfoRepository.findByDocId(docId);

            const rows = allLeads.map((lead: any) => ({
                "New ITMS ID": lead.new_itms_ticket_id || "",
                "Previous ITMS ID": lead.previous_itms_ticket_id || "",
                Status: lead.tagged_status || "",
                "Rejection Reason": lead.tagged_status === "Rejected" ? lead.rejection_reason || "" : "NA",
                "Tagged On":
                    lead.tagged_status === "Tagged" && lead.Tagged_on
                        ? moment(lead.Tagged_on).format("YYYY-MM-DD HH:mm:ss")
                        : "NA",
            }));

            const fileBuffer = await FileWriterUtilityService.generateXlsxFileAndReturnBuffer(rows);
            const fileName = `health_renewal_tagging_report_${docId}.xlsx`;

            const docId2 = await documentServiceUpload({ buffer: fileBuffer, originalname: fileName });
            const accessTokens = await this.documentAPIService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.HEALTH_RENEWAL_TAGGING,
                docId2,
                "",
            );
            const attachmentUrl = `${this.docServiceBaseUrl}${this.docServiceGetDocUrl}${accessTokens[0]}`;

            const recipient = sheet.uploaded_by;
            if (!recipient) {
                this.logger.warn(
                    `HealthRenewalTaggingService ~ sendTaggingReportEmail ~ no recipient for doc_id ${docId}`,
                );
                return;
            }

            await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.HEALTH_RENEWAL_TAGGING,
                {
                    data: {
                        template_name: Constants.HEALTH_RENEWAL_TAGGING_REPORT_TEMPLATE,
                        template_variable: "",
                        to: JSON.stringify({ [recipient]: "" }),
                        attachment_path: JSON.stringify({ [fileName]: attachmentUrl }),
                        custom_attachment_name: true,
                    },
                },
                docId2,
            );

            await this.healthRenewalTaggingSheetRepository.markReportSent(docId, docId2);
            this.logger.info(`HealthRenewalTaggingService ~ sendTaggingReportEmail ~ report sent for doc_id ${docId}`);
        } catch (err) {
            this.logger.error(`HealthRenewalTaggingService ~ sendTaggingReportEmail ~ err for doc_id ${docId}:`, err);
        }
    }
}
