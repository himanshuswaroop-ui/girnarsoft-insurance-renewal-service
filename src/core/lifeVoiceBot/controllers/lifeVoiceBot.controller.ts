import { Controller, Get, Post, Query } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { LifeVoiceBotService } from "../services/lifeVoiceBot.service";

@Controller("life-vb")
export class LifeVoiceBotController {
    constructor(private readonly lifeVoiceBotService: LifeVoiceBotService) {}

    @Get("/push-vb-leads")
    async pushVbLeads(@Query("limit") limit?: string) {
        try {
            const limitNum = limit ? Number(limit) : Constants.LIFE_VOICE_BOT_PUSH_LIMIT;
            return await this.lifeVoiceBotService.pushVbLeads(limitNum);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LVBC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("/check-ptd-movement")
    async checkPtdMovement(@Query("uniq_id") uniqId: string) {
        try {
            return await this.lifeVoiceBotService.checkPtdMovement(uniqId);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LVBC002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("/send-payment-link")
    async sendPaymentLink(@Query("uniq_id") uniqId: string) {
        try {
            return await this.lifeVoiceBotService.sendPaymentLink(uniqId);
        } catch (error) {
            if (error?.code && error?.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LVBC004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("/skip-call")
    async skipCall(@Query("limit") limit?: string) {
        try {
            const limitNum = limit ? Number(limit) : Constants.LIFE_VOICE_BOT_PUSH_LIMIT;
            return await this.lifeVoiceBotService.skipCall(limitNum);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("LVBC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
