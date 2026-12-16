import { Body, Controller, Get, Param, Post, Query, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { CommonFlowService } from "../services/commonFlow.service";
import {
    InsertSplitPdfsDataDto,
    RenewalNoticeMotorAPIRequestQueryDto,
    RenewalNoticeParamDto,
    RenewalNoticeRequestQueryDto,
} from "../dto/renewalNoticeModule.dto";
import { InputDto } from "../interfaces/renewalNoticeModule.interface";
import { FilesInterceptor } from "@nestjs/platform-express";
import * as fs from "fs";
import * as path from "path";
import { ApiTags } from "@nestjs/swagger";
import { Constants } from "src/config/constants/constants";
import { RenewalNoticeMotorAPIService } from "../services/renewalNoticeMotorAPI.service";

@ApiTags("RenewalNotice")
@Controller("/renewalNotice/v1/:productType")
export class RenewalNoticeController {
    constructor(
        private readonly renewalNoticeCommonFlowService: CommonFlowService,
        private readonly renewalNoticeMotorAPIService: RenewalNoticeMotorAPIService,
    ) {}

    @Post("/upload")
    @UseInterceptors(
        FilesInterceptor("files", Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_MAX_FILE_INPUT, {
            dest: "uploads/",
        }),
    )
    async uploadRenewalNotice(
        @Query() queryParams: RenewalNoticeParamDto,
        @UploadedFiles() files: Express.Multer.File[],
    ) {
        const renewalNoticeInput = {} as InputDto<RenewalNoticeParamDto, Express.Multer.File>;

        renewalNoticeInput.files = files;
        renewalNoticeInput.params = queryParams;
        try {
            const uploadsDir = path.join(__dirname, "..", "uploads");
            if (!fs.existsSync(uploadsDir)) {
                fs.mkdirSync(uploadsDir);
            }
            const response = await this.renewalNoticeCommonFlowService.uploadRenewalNotice(renewalNoticeInput);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/downloadAndSave")
    async rnDownloadAndSave() {
        try {
            const response = await this.renewalNoticeCommonFlowService.setSheetData();
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get(`/setPolicyNumber`)
    async setPolicyNumber(@Param("productType") productType: string, @Query() query: RenewalNoticeRequestQueryDto) {
        try {
            const response = await this.renewalNoticeCommonFlowService.setPolicyNumber(productType, query);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/setTicketId")
    async setTicketId(@Param("productType") productType: string, @Query() query: RenewalNoticeRequestQueryDto) {
        try {
            const response = await this.renewalNoticeCommonFlowService.setTicketId(productType, query);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/sendRnToItms")
    async sendRnToItms(@Param("productType") productType: string, @Query() query: RenewalNoticeRequestQueryDto) {
        try {
            const response = await this.renewalNoticeCommonFlowService.sendRnToItms(productType, query);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/sendRnToLmw")
    async sendRnToLmw(@Param("productType") productType: string, @Query() query: RenewalNoticeRequestQueryDto) {
        try {
            const response = await this.renewalNoticeCommonFlowService.sendRnToLmw(productType, query);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get(`/setPolicyNumberForSplittedPdf`)
    async setPolicyNumberForSplittedPdf(@Query() query: RenewalNoticeRequestQueryDto) {
        try {
            const response = await this.renewalNoticeCommonFlowService.setPolicyNumberForSplittedPdf(query);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Post(`/updateSplittedPdfs`)
    async updateSplittedPdfs(@Body() body: any) {
        try {
            const response = await this.renewalNoticeCommonFlowService.updateSplittedPdfs(body);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Post(`/insertSplittedPdfs`)
    async insertSplittedPdfs(@Body() body: InsertSplitPdfsDataDto) {
        try {
            const response = await this.renewalNoticeCommonFlowService.insertSplittedPdfs(body);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/markStuckRenewalNoticesAsFailed")
    async markStuckRenewalNoticesAsFailed() {
        try {
            const updateResponse = await this.renewalNoticeCommonFlowService.markStuckRenewalNoticesAsFailed();
            return { status: true, data: updateResponse };
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/getRenewalNoticeFromApi")
    async getRenewalNoticeFromApi(@Query() query: RenewalNoticeMotorAPIRequestQueryDto) {
        try {
            const response = await this.renewalNoticeMotorAPIService.getRenewalNoticeFromApi(query);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }
}
