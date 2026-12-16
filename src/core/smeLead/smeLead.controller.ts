import { Body, Controller, Get, Post, Put, Query } from "@nestjs/common";
import { SMELeadReportDto, SmeLeadRepushDto } from "./dto/smeLeadReport.dto";
import { SMELeadListingDto } from "./dto/smeLeadListing.dto";
import { DashboardListingDto } from "./dto/dashboard.dto";
import { SMELeadDetailsDto } from "./dto/smeLeadDetails.dto";
import { RenewalIntimationSubmissionDto } from "./dto/renewalIntimationSubmission.dto";
import { UpdateRenewalStatusDto } from "./dto/updateRenewalStatus.dto";
import { SMELeadReportService } from "./services/smeLeadReport.service";
import { SMELeadService } from "./services/smeLead.service";

@Controller("/smeLead/v1")
export class SMELeadController {
    constructor(
        private readonly smeLeadReportService: SMELeadReportService,
        private readonly smeLeadService: SMELeadService,
    ) {}

    // @Get('/dailyAlerts')
    // async healthLeadPushAlerts(@Query() queryParam: HealthLeadAlertDto) {
    //     try {
    //         return await this.healthLeadAlertService.healthLeadPushAlerts(queryParam);
    //     } catch (error) {
    //         return Promise.reject(error);
    //     }
    // }

    @Get("/leads")
    async getSuccessLeads(@Query() query: SMELeadReportDto) {
        try {
            return await this.smeLeadReportService.getAllLeads(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/failed-leads")
    async getFailedLeads(@Query() query: SMELeadReportDto) {
        try {
            return await this.smeLeadReportService.getAllFailedLeads(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Post("/repush")
    async repushLeads(@Body() reqBody: SmeLeadRepushDto) {
        try {
            return await this.smeLeadService.repushSmeLeads(reqBody);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Post("/list")
    async getSmeLeadListing(@Body() body: DashboardListingDto) {
        try {
            return await this.smeLeadService.getDashboardRenewalData(body);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/lead-Details")
    async getSmeLeadDetails(@Query() query: SMELeadDetailsDto) {
        try {
            return await this.smeLeadService.getSmeLeadDetails(query.leadId, query.source);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Post("/submit-renewal-intimation")
    async submitRenewalIntimation(@Body() body: RenewalIntimationSubmissionDto) {
        try {
            return await this.smeLeadService.submitRenewalIntimation(body);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Put("/update-lead-renewal-status")
    async updateLeadRenewalStatus(@Query("leadId") leadId: string, @Body() body: UpdateRenewalStatusDto) {
        try {
            return await this.smeLeadService.updateRenewalStatus(leadId, body);
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
