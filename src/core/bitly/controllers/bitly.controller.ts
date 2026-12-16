import { Controller, Get, Param, Post, Query, Req, UploadedFile, UseInterceptors } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { BitlyDataDto, BitlyProcessQuery, BitlySheetListDto, GetBitlyProcessParamDto } from "../dto/bitly.dto";
import { BitlyService } from "../services/bitly.service";
import { BitlyHealthService } from "../services/bitly.health.service";
import { FileInterceptor } from "@nestjs/platform-express";
import { Constants } from "src/config/constants/constants";
import { diskStorage } from "multer";
import { BitlyReportService } from "../services/bitly-report.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Controller("/bitly/v1/")
export class BitlyController {
    constructor(
        private readonly bitlyService: BitlyService,
        private readonly bitlyHealthService: BitlyHealthService,
        private readonly bitlyReportService: BitlyReportService,
    ) {}

    @Post("upload")
    @UseInterceptors(
        FileInterceptor("file", {
            storage: diskStorage({
                destination: Constants.UPLOAD_PATH, // Directory to save files
                filename: (req, file, callback) => {
                    const filename = `${Date.now()}-${file.originalname}`;
                    callback(null, filename);
                },
            }),
        }),
    )
    async uploadBitly(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
        try {
            console.log(" upload bitly url ");
            console.log(" file path ", file.path);

            // tslint:disable-next-line
            const response = await this.bitlyService.uploadBitlyDataFile(file, req["user"]);

            console.log(" upload bitly url response");
            return response;
        } catch (e) {
            console.log(" upload bitly url error");
            console.log(e);
            return Promise.reject(e);
        }
    }

    @Get("parseSheet")
    async parseBitlySheet() {
        try {
            const response = await this.bitlyService.parseBitlySheet();
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("process/:productType")
    @ApiTags()
    async processBitly(@Param() params: GetBitlyProcessParamDto, @Query() query: BitlyProcessQuery) {
        try {
            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                return await this.bitlyService.processBitlyUrl(query);
            } else if (params.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                return await this.bitlyHealthService.processBitlyUrl(query);
            }
        } catch (exception) {
            return Promise.reject(exception);
        }
    }

    @Get("bitlyData")
    async getBitlyData(@Query() query: BitlyDataDto) {
        try {
            return await this.bitlyReportService.getBitlyDashData(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("bitlySheetData")
    async getBitlySheetData(@Query() query: BitlySheetListDto) {
        try {
            const sheetResp = await this.bitlyReportService.getBitlySheetData(query);
            return Promise.resolve({ message: "Data fetched Successfully", data: sheetResp, status: 200 });
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
