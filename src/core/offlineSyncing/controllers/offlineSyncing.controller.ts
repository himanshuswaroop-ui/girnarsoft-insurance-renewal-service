import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { MotorOfflineSyncService } from "../services/motor.service";
import { Constants } from "src/config/constants/constants";
import { GetOfflineSyncingProcessParamDto, GetOfflineSyncingProcessQueryDto } from "../dto/offlineSyncing.dto";
import { HealthOfflineSyncService } from "../services/health.service";

@Controller("/offline-syncing/v1/:productType")
export class OfflineSyncingController {
    constructor(
        private readonly motorOfflineSyncService: MotorOfflineSyncService,
        private readonly healthOfflineSyncService: HealthOfflineSyncService,
    ) {}

    @Get("/process")
    @ApiTags()
    async processBitly(
        @Query() query: GetOfflineSyncingProcessQueryDto,
        @Param() params: GetOfflineSyncingProcessParamDto,
    ) {
        try {
            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                return await this.motorOfflineSyncService.processLead(query);
            } else if (params.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                return await this.healthOfflineSyncService.processLead(query);
            }
        } catch (exception) {
            return Promise.reject(exception);
        }
    }
}
