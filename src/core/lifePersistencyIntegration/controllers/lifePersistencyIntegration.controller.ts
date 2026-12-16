import { Controller, Get, Query } from "@nestjs/common";
import { LifePersistencyIntegrationProcessService } from "../services/lifePersistencyIntegrationProcess.service";
import { ServiceError } from "src/decorators/service-error.decorator";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";

@Controller("life-persistency-integration")
export class LifePersistencyIntegrationController {
    constructor(private readonly processService: LifePersistencyIntegrationProcessService) {}

    /**
     * Process pending docs from life_persistency_integration: fetch brokerage API and store response
     * @param limit optional batch size (default 10)
     */
    @Get("/process")
    @ServiceError("LPIC001", MessageConstants.LIFE_PERSISTENCY_INTEGRATION_PROCESS_FAILED)
    async process(@Query("limit") limit?: string) {
        const limitNum = limit ? parseInt(limit, 10) : Constants.LIFE_PERSISTENCY_INTEGRATION_PROCESS_LIMIT;
        return await this.processService.process(limitNum);
    }
}
