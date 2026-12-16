import { Controller, Get, Param, Query, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { BitlyCountReportService } from "../services/bitlyCountReportService";
import { BitlyCountQueryDto } from "../dto/bitly-count-report.dto";

@ApiTags("BitlyCountReport")
@Controller("bitly/report/v1/:productType")
export class BitlyCountReportController {
    constructor(private readonly bitlyCountReportService: BitlyCountReportService) {}

    @Get("/updateBitlyCounts")
    async updateBitlyCounts(@Param("productType") productType: string) {
        try {
            const response = await this.bitlyCountReportService.updateBitlyCounts(productType);
            return response;
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/fetchReport")
    async fetchBitlyCounts(@Param("productType") productType: string, @Query() query: BitlyCountQueryDto) {
        try {
            if (query?.itms_ticket_id) {
                return await this.bitlyCountReportService.fetchTicketData(productType, query.itms_ticket_id);
            }
            const response = await this.bitlyCountReportService.fetchBitlyCounts(productType, query);
            return response;
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/data-dump")
    async dataDump(
        @Param("productType") productType: string,
        @Query() query: BitlyCountQueryDto,
        @Res() res: Response,
    ) {
        try {
            const response = await this.bitlyCountReportService.dataDump(productType, query, res);
            return response;
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
