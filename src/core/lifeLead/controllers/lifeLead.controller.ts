import { Controller, Get, Query } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { LifeLeadLMWService } from "../services/lifeLeadLMW.service";

@Controller("life-lead")
export class LifeLeadController {
    constructor(private readonly lifeLeadLMWService: LifeLeadLMWService) {}

    @Get("/push-to-lmw")
    async pushToLMW(@Query("limit") limit?: string) {
        try {
            const limitNum = limit ? Number(limit) : Constants.LIFE_LEAD_LMW_PUSH_LIMIT;
            return await this.lifeLeadLMWService.pushLifeLeadsToLMW(limitNum);
        } catch (error) {
            if (error?.code && error?.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LLC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
