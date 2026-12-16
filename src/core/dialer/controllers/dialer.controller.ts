import { Body, Controller, Get, Param, Post, Put, Query, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiTags } from "@nestjs/swagger";
import { DialerService } from "../services/dialer.service";
import { CustomerPushToDialerDto, DealerPushToDealerDto, DialerBodyDto, SendEmailDto } from "../dto/dialer.dto";
import { InputDto } from "../interfaces/dialer.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Controller("/dialer/v1/")
@ApiTags("dialer")
export class DialerController {
    constructor(private readonly dialerService: DialerService) {}

    @Post("upload")
    @UseInterceptors(FileInterceptor("file"))
    async uploadBitly(@Body() body: DialerBodyDto, @UploadedFile() file: Express.Multer.File) {
        const inputDto = {} as InputDto<DialerBodyDto, Express.Multer.File>;
        inputDto.body = body;
        inputDto.file = file;
        try {
            const response = await this.dialerService.uploadDialerLead(inputDto);
            return Promise.resolve(response);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("updateCustomerLeads")
    async updateCustomerLeads(@Query() query: CustomerPushToDialerDto) {
        try {
            await this.dialerService.updateCustomerLeads(query);
            return Promise.resolve({ status: 200, message: "Status Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DC002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("pushCustomerLeads")
    async pushCustomerLeads(@Query() query: CustomerPushToDialerDto) {
        try {
            await this.dialerService.pushCustomerLeads(query);
            return Promise.resolve({ status: 200, message: "Status Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("updateDealerLeads")
    async updateDealerLead(@Query() query: CustomerPushToDialerDto) {
        try {
            await this.dialerService.updateDealerLeads(query);
            return Promise.resolve({ status: 200, message: "Status Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DC004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("pushDealerLeads")
    async pushDealerLeads(@Query() query: DealerPushToDealerDto) {
        try {
            await this.dialerService.pushDealerLeads(query);
            return Promise.resolve({ status: 200, message: "Status Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DC005", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    @Get("notify")
    async notify(@Query() query: SendEmailDto) {
        try {
            await this.dialerService.notify(query);
            return Promise.resolve({ status: 200, message: "Notified Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DC006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
