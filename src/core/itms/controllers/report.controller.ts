import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { ReportService } from "../services/report.service";
import { GetEligibleLeadsParamsDto, GetEligibleLeadsQueryDto } from "../dto/report.dto";

@Controller("/itms/v1/:productType")
@ApiTags("itms")
export class ItmsReportController {
    constructor(private readonly reportService: ReportService) {}

    @Get("/lead-push-counts")
    @ApiTags("Get renewal lead counts")
    async getLeadPushCounts(@Param() params: GetEligibleLeadsParamsDto, @Query() query: GetEligibleLeadsQueryDto) {
        try {
            const productType = params.productType;
            const serviceResponse = await this.reportService.getLeadPushCount(query, productType);
            return serviceResponse;
        } catch (error) {
            console.log("exception", error);
            return Promise.reject(error);
        }
    }
}
