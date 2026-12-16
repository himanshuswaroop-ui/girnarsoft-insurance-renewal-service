import { Controller, Get, Query, Req, Res, Param } from "@nestjs/common"; // added Param here
import { ApiTags } from "@nestjs/swagger";
import { RenewalNoticeInsurerWiseReportsDto, RenewalNoticeReportsDto } from "../dto/renewalNoticeReport.dto";
import { RenewalNoticeReportsService } from "../services/renewalNoticeReports.service";
import { Response } from "express";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { Constants } from "src/config/constants/constants"; // added constants
@ApiTags("RenewalNoticeReports")
@Controller("/renewalNoticeReports/v1/")
export class RenewalNoticeReportsController {
    constructor(private readonly renewalNoticeReportsService: RenewalNoticeReportsService) {}

    @Get("/count")
    async getRNCount(@Query() query: RenewalNoticeReportsDto) {
        try {
            const response = await this.renewalNoticeReportsService.getRNCount(query);
            return response;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("/data")
    async getRNData(@Query() query: RenewalNoticeReportsDto, @Res() res: Response) {
        try {
            console.log(" started execution ");
            // with compression
            return await this.renewalNoticeReportsService.getRenewalNoticeDownloadDataCompress(query, res);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRC002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("/countByInsurer")
    async getCountByInsurer(@Query() query: RenewalNoticeInsurerWiseReportsDto) {
        try {
            const response = await this.renewalNoticeReportsService.getInsurerWiseRNCount(query);
            return Promise.resolve(response);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }

            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("/mergedStatus")
    async getMergedStatus(@Req() req, @Query() query: RenewalNoticeReportsDto) {
        try {
            const response = await this.renewalNoticeReportsService.getMergedStatus(query);
            return Promise.resolve(response);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }

            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRC004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    @Get("/merged-status-data-dump")
    async downloadMergedStatusDumpData(@Query() query: RenewalNoticeReportsDto, @Res() res: Response) {
        try {
            const businessType = Number(query?.business_type);

            let response;
            if (businessType === 1) {
                response = await this.renewalNoticeReportsService.getMotorMergedStatus(query, res);
            }
            return response;
        } catch (err) {
            console.error("Error in controller:", err);
            res.status(500).send("Internal Server Error");
        }
    }
    @Get("/sheetStatus")
    async getSheetStatus(@Req() req, @Query() query: RenewalNoticeReportsDto) {
        try {
            const response = await this.renewalNoticeReportsService.getSheetStatus(query);
            return Promise.resolve(response);
        } catch (error) {
            console.log(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }

            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRC005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
    @Get("/sheet-status-data-dump")
    async downloadSheetStatusDumpData(@Query() query: RenewalNoticeReportsDto, @Res() res: Response) {
        try {
            const businessType = Number(query?.business_type);

            let response;
            if (businessType === 1) {
                response = await this.renewalNoticeReportsService.getMotorSheetStatus(query, res);
            }
            return response;
        } catch (err) {
            console.error("Error in controller:", err);
            res.status(500).send("Internal Server Error");
        }
    }
    @Get("/businessDashboardDownload")
    async getBusinessDashboardDownload(@Query() query: RenewalNoticeInsurerWiseReportsDto, @Res() res: Response) {
        try {
            return await this.renewalNoticeReportsService.getBusinessDashboardDownloadDataCompress(query, res);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRC006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
