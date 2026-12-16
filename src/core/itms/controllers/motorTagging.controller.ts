import { BadRequestException, Controller, Get, HttpException, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MotorTaggingReconQueryDto } from "../dto/motorTagging.dto";
import { MotorTaggingService } from "../services/motorTagging.service";

@Controller("/itms/v1/motor-tagging")
@ApiTags("itms")
export class MotorTaggingController {
    constructor(private readonly motorTaggingService: MotorTaggingService) {}

    @Get("/missing-report-events/reconcile")
    async reconcileMissingReportEvents(@Query() query: MotorTaggingReconQueryDto) {
        try {
            return await this.motorTaggingService.reconcileMissingReportEvents(query);
        } catch (error) {
            if (error instanceof BadRequestException || error instanceof HttpException) {
                throw error;
            }

            return Promise.reject(
                ResponseFormatter.getFormattedError("MTR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
