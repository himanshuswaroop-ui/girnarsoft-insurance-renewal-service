import { Controller, Get, Param, Query, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { MotorLeadPushReportService } from "./services/motorLeadPushReport.service";
import {
    FetchItmsFailedLeadPushDataDto,
    FetchLeadPushCountDto,
    FetchLeadPushCountDto as UpdateInsertCountLeadPushDto,
} from "./dto/leadPushReport.dto";
import { Constants } from "src/config/constants/constants";
import { HealthLeadPushReportService } from "./services/healthLeadPushReport.service";
import { Response } from "express";

@ApiTags("LeadPushReport")
@Controller("/leadPushReport/v1/:productType")
export class LeadPushReportController {
    constructor(
        private readonly motorLeadPushReportService: MotorLeadPushReportService,
        private readonly healthLeadPushReportService: HealthLeadPushReportService,
    ) {}

    @Get("/updateCounts")
    public async updateCounts(@Param("productType") productType: string) {
        try {
            let response;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.motorLeadPushReportService.updateMotorLeadPushCounts();
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                response = await this.healthLeadPushReportService.updateHealthLeadPushCounts();
            }
            return Promise.resolve(response);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/fetchReport")
    public async fetchLeadPushReport(
        @Param("productType") productType: string,
        @Query() query: UpdateInsertCountLeadPushDto,
    ) {
        try {
            let response;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.motorLeadPushReportService.getMotorLeadPushCounts(productType, query);
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                response = await this.healthLeadPushReportService.getHealthLeadPushCounts(productType, query);
            }
            return Promise.resolve(response);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/data-dump")
    async downloadDumpData(
        @Param("productType") productType: string,
        @Query() query: FetchLeadPushCountDto,
        @Res() res: Response,
    ) {
        try {
            let response;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.motorLeadPushReportService.getMotorLeadPushDownloadData(query, res);
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                response = await this.healthLeadPushReportService.getHealthLeadPushDownloadData(query, res);
            }
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/itms-failed-data-dump")
    async downloadItmsFailedDumpData(
        @Param("productType") productType: string,
        @Query() query: FetchItmsFailedLeadPushDataDto,
        @Res() res: Response,
    ) {
        try {
            let response;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.motorLeadPushReportService.getMotorItmsFailedLeadData(query, res);
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                response = await this.healthLeadPushReportService.getHealthItmsFailedLeadData(query, res);
            }
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }
}
