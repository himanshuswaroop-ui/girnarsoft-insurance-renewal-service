import { Body, Controller, Get, Post, Put, Query, UseInterceptors } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { MotorOfflineBookingQueryDto, MotorOfflineDataDto, UpdateLmsQueryDto } from "../dto/motorOfflineModule.dto";
import { MotorOfflineBookingService } from "../services/motorOfflineBooking.service";
import { FileInterceptor } from "@nestjs/platform-express";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Controller("/motor/offline/v1/")
export class MotorOfflineBookingController {
    constructor(private readonly motorOfflineBookingService: MotorOfflineBookingService) {}

    @Post("create")
    @UseInterceptors(FileInterceptor("file"))
    async bookMotorOffline(@Body() reqBody: MotorOfflineBookingQueryDto) {
        try {
            const response = await this.motorOfflineBookingService.createMotorOfflineRequest(reqBody);
            return Promise.resolve(response);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("syncStatusAtLms")
    @ApiTags()
    async updateLms(@Query() query: UpdateLmsQueryDto) {
        try {
            await this.motorOfflineBookingService.checkStatusAndUpdateLms(query);
            return Promise.resolve({ status: 200, message: "Status Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("/offlineData")
    async returnOfflineBookingData(@Query() query: MotorOfflineDataDto) {
        try {
            return await this.motorOfflineBookingService.getMotorOfflineBookingData(query);
        } catch (err) {
            return Promise.reject(err);
        }
    }
}
