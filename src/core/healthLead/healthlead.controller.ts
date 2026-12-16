import { Body, Controller, Get, Post, Query, Req, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Response } from "express";
import * as fs from "fs";
import * as path from "path";
import { HealthLeadAlertDto } from "./dto/healthLeadAlert.dto";
import { HealthLeadAlertService } from "./services/healthLeadAlerts.service";
import { HealthLeadReportService } from "./services/healthLeadReport.service";
import { HealthLeadReportDto } from "./dto/healthLeadReport.dto";
import { IHealthLeadStats } from "./interfaces/healthLead.interface";
import { HealthLeadCountDto, HealthLeadRepushDto } from "./dto/healthLead.dto";
import { HealthLeadService } from "./services/healthLead.service";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { HealthCustomerPolicyDetailsDto } from "./dto/healthCustomerPolicyDetails.dto";
import { HealthCustomerPolicyDetailsService } from "./services/healthCustomerPolicyDetails.service";
import { HealthLeadReportRenewBuyService } from "./services/healthLeadReport.RenewBuy.service";
import { HealthRenewalTaggingFailedDownloadDto } from "./dto/healthRenewalTaggingFailedDownload.dto";
import { HealthRenewalTaggingRepushDto } from "./dto/healthRenewalTaggingRepush.dto";
import { HealthRenewalTaggingService } from "./services/healthRenewalTagging.service";

@Controller("/healthLead/v1")
export class HealthLeadController {
    constructor(
        private readonly healthLeadAlertService: HealthLeadAlertService,
        private readonly healthLeadReportService: HealthLeadReportService,
        private readonly healthLeadReportRenewBuyService: HealthLeadReportRenewBuyService,
        private readonly healthLeadService: HealthLeadService,
        private readonly healthCustomerPolicyDetailsService: HealthCustomerPolicyDetailsService,
        private readonly healthRenewalTaggingService: HealthRenewalTaggingService,
    ) {}

    @Get("/dailyAlerts")
    async healthLeadPushAlerts(@Query() queryParam: HealthLeadAlertDto) {
        try {
            return await this.healthLeadAlertService.healthLeadPushAlerts(queryParam);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/leads")
    async getSuccessLeads(@Query() query: HealthLeadReportDto) {
        try {
            return await this.healthLeadReportService.returnAllLeads(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/failed-leads")
    async getFailedLeads(@Query() query: HealthLeadReportDto) {
        try {
            return await this.healthLeadReportService.returnFailedLeads(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/leads/stats")
    async getLeadStats(@Query() query: IHealthLeadStats) {
        try {
            return await this.healthLeadReportService.getSuccessFailedLeadsCount(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/renewbuy-audit-report")
    async getRenewBuyLeadAuditReport(@Query() query: HealthLeadReportDto) {
        try {
            return await this.healthLeadReportRenewBuyService.getRenewBuyLeadAuditReport(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Post("/repush")
    async repushLeads(@Body() reqBody: HealthLeadRepushDto) {
        try {
            return await this.healthLeadService.repushHealthLead(reqBody);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/monthlyEligibleLeadsCount")
    async fetchMontlyEligibleLeads(@Query() query: HealthLeadCountDto) {
        try {
            const response = await this.healthLeadReportService.fetchAndSaveMontlyEligibleLeadsCountFromITMS(query);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/customer-policy-details")
    async getCustomerPolicyDetails(@Query() query: HealthCustomerPolicyDetailsDto) {
        try {
            const response = await this.healthCustomerPolicyDetailsService.getCustomerPolicyDetails(query);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HCPD001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/renewal-tagging-failed/download")
    async downloadRenewalTaggingFailedLeads(
        @Query() query: HealthRenewalTaggingFailedDownloadDto,
        @Res() res: Response,
    ) {
        try {
            if (query.startDate && query.endDate) {
                const start = new Date(query.startDate);
                const maxEnd = new Date(start);
                maxEnd.setDate(maxEnd.getDate() + 60);
                const end = new Date(query.endDate);
                if (end > maxEnd) {
                    query.endDate = maxEnd.toISOString().split("T")[0];
                }
            }
            return await this.healthRenewalTaggingService.downloadTaggingFailedLeads(query, res);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTFD002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Post("/renewal-tagging/upload")
    @UseInterceptors(
        FileInterceptor("file", {
            dest: (() => {
                const uploadsDir = path.resolve("uploads");
                if (!fs.existsSync(uploadsDir)) {
                    fs.mkdirSync(uploadsDir, { recursive: true });
                }
                return uploadsDir;
            })(),
        }),
    )
    async uploadRenewalTaggingSheet(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
        try {
            return await this.healthRenewalTaggingService.uploadSheet(file, req.headers["x-user-id"] as string);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTU001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // cron for mannual tagging of health renewal leads
    @Get("/renewal-tagging/process-batch")
    async processRenewalTaggingBatch() {
        try {
            return await this.healthRenewalTaggingService.processTaggingBatch();
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTCB001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // crons for auto retry of failed health renewal tagging, one per attempt value:
    // ?attempt=0 (default): leads > 48h old with repush_attempts = 0
    // ?attempt=1 (final):   leads > 5 days old with repush_attempts = 1
    @Get("/renewal-tagging/failed/repush-batch")
    async repushFailedRenewalTaggingBatch(@Query() query: HealthRenewalTaggingRepushDto) {
        try {
            return await this.healthRenewalTaggingService.repushFailedTaggingBatch(query.attempt ?? 0);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HRTRB001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
