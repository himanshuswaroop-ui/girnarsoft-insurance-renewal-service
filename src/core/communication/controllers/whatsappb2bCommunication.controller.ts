import { Controller, Get, Headers, Param, Post, Query, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import {
    UploadWhatsAppB2BCommunicationQueryDto,
    WhatsappB2BCommunicationHeadersDto,
    WhatsappB2BCommunicationParamsDto,
    WhatsappB2BCommunicationQueryDto,
} from "../dto/communication.dto";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Response } from "express";
import { FileInterceptor } from "@nestjs/platform-express";
import { InputDto } from "../interfaces/communication.interface";
import { WhatsAppB2BCommunicationService } from "../service/whatsapp-b2b-communication.service";

@Controller("/whatsAppB2BCommunication/v1/:productType")
export class WhatsAppB2BCommunicationController {
    constructor(private readonly whatsAppB2BCommService: WhatsAppB2BCommunicationService) {}

    @Post("/upload")
    @UseInterceptors(FileInterceptor("file"))
    async upload(
        @Query() query: UploadWhatsAppB2BCommunicationQueryDto,
        @Param() params: WhatsappB2BCommunicationParamsDto,
        @UploadedFile() file: Express.Multer.File,
        @Headers() headers: WhatsappB2BCommunicationHeadersDto,
    ) {
        const inputDto = {} as InputDto<
            UploadWhatsAppB2BCommunicationQueryDto,
            Express.Multer.File,
            WhatsappB2BCommunicationParamsDto,
            WhatsappB2BCommunicationHeadersDto
        >;

        inputDto.query = query;
        inputDto.file = file;
        inputDto.param = params;
        inputDto.headers = headers;
        try {
            const response = await this.whatsAppB2BCommService.upload(inputDto);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return ResponseFormatter.getFormattedError(
                "WB2COCC001",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(err),
            );
        }
    }

    @Get("/process")
    async processCommunication(
        @Param() param: WhatsappB2BCommunicationParamsDto,
        @Query() query: WhatsappB2BCommunicationQueryDto,
    ) {
        try {
            const response = await this.whatsAppB2BCommService.processWhatsAppB2BCommunication(
                query,
                param.productType,
            );
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return ResponseFormatter.getFormattedError(
                "WB2COCC002",
                MessageConstants.INTERNAL_ERROR,
                JSON.stringify(err),
            );
        }
    }
}
