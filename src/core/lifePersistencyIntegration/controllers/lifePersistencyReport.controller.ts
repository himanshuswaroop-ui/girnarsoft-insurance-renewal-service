import { Controller, Get, Query } from "@nestjs/common";
import { LifePersistencyReportService } from "../services/lifePersistencyReport.service";
import { ServiceError } from "src/decorators/service-error.decorator";
import { MessageConstants } from "src/config/constants/message.constants";
import { LifePersistencyReportQueryDto } from "../dto/lifePersistencyIntegration.dto";

@Controller("life-persistency-integration-report")
export class LifePersistencyReportController {
    constructor(private readonly reportService: LifePersistencyReportService) {}

    /**
     * Get dashboard report data for life persistency integration
     * @param from date in DD/MM/YYYY format
     * @param to date in DD/MM/YYYY format
     * @param insurer_id filter by insurer
     */
    @Get("/dashboard-data")
    @ServiceError("LPIR001", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_REPORT_FAILED)
    async report(@Query() query: LifePersistencyReportQueryDto) {
        return await this.reportService.getReport(query);
    }
}
