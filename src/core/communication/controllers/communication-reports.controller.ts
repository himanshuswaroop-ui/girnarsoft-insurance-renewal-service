import { Response } from "express";
import { Body, Controller, Res, Post, Get, Query, Inject } from "@nestjs/common";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { CommunicationReportDto, GetCommunicationLogDto } from "../dto/communication-report.dto";
import { CommunicationUTMReportsService } from "../service/communication-utm-report.service";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";

@Controller("/communicationReports/v1")
export class CommunicationReportsController {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly commUtmReportService: CommunicationUTMReportsService,
    ) {}

    @Post("/communication-utm-data")
    async getCommunicationReportData(@Body() reqBody: CommunicationReportDto) {
        try {
            console.log(" inside getCommunicationreportData method", reqBody);
            const reportData = await this.commUtmReportService.getCommunicationUtmData(reqBody);
            return Promise.resolve({ status: true, data: reportData });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CRC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Post("/utm-failure-dump")
    async getUtmFailureDump(@Body() reqBody: CommunicationReportDto, @Res() res: Response) {
        try {
            console.log(" inside getCommunicationreportData method", reqBody);
            const responseBuffer = await this.commUtmReportService.downloadUtmFailureDump(reqBody);
            res.set({
                "Content-Disposition": 'attachment; filename="Failure_Dump.xlsx"',
                "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            });

            res.send(responseBuffer);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CRC002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/get-communication-log")
    async getCommunicationLog(@Query() query: GetCommunicationLogDto) {
        try {
            this.logger.debug(" CommunicationReportsController ~ getCommunicationLog ~ query:", query);
            const commLogData = await this.commUtmReportService.getCommunicationLogData(query);
            return Promise.resolve({ status: true, data: commLogData });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CRC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
