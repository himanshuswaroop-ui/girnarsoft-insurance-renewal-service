import { Controller, Get, Param, Post, Query, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiTags } from "@nestjs/swagger";
import { B2CLostRenewalsService } from "../services/b2cLostRenewals.service";
import { B2CLostRenewalsQueryDto } from "../dto/b2cLostRenewals.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@ApiTags("B2CLostRenewalsController")
@Controller("/b2cLostRenewals/v1/")
export class B2CLostRenewalsController {
    constructor(private readonly b2cLostRenewalsService: B2CLostRenewalsService) {}

    @Post("/:productType/upload")
    @UseInterceptors(FileInterceptor("file"))
    public async uploadLostLeadFile(
        @Param("productType") productType: string,
        @UploadedFile() file: Express.Multer.File,
        @Query("isSentToLms") isSentToLms?: string,
        @Query("isCommSent") isCommSent?: string,
    ) {
        try {
            // Validate that at least one flag is provided
            if (!isSentToLms && !isCommSent) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "BLRS018",
                        MessageConstants.INVALID_REQUEST,
                        "At least one flag is required: isSentToLms or isCommSent",
                    ),
                );
            }

            const flags = {
                isSentToLms: isSentToLms === "true",
                isCommSent: isCommSent === "true",
            };

            const result = await this.b2cLostRenewalsService.uploadLostLeadFile(productType, flags, file);
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Post("/:productType/prepareAndAddLostLead")
    public async prepareAndAddLostLead(
        @Param("productType") productType: string,
        @Query("batchSize") batchSize?: string,
    ) {
        try {
            const result = await this.b2cLostRenewalsService.prepareAndAddLostLead(
                productType,
                batchSize ? parseInt(batchSize, 10) : undefined,
            );
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/:productType/sendCommunication")
    public async sendB2cLostRenewalsCommunication(
        @Param("productType") productType: string,
        @Query() query: B2CLostRenewalsQueryDto,
    ) {
        try {
            const result = await this.b2cLostRenewalsService.sendB2cLostRenewalsCommunication(productType, query);
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/:productType/sendToLms")
    public async sendToLms(@Param("productType") productType: string, @Query("limit") limit: string) {
        try {
            const result = await this.b2cLostRenewalsService.sendToLms(productType, limit ? parseInt(limit, 10) : 10);
            return Promise.resolve(result);
        } catch (err) {
            return Promise.reject(err);
        }
    }
}
