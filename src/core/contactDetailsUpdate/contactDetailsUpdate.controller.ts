import { Body, Controller, Post, Query, UploadedFile, UseInterceptors, Get, Req } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ContactDetailsUpdateDto, ContactDetailsUpdateParamDto } from "./dto/contactDetailsUpdate.dto";
import * as fs from "fs";
import * as path from "path";
import { ContactDetailsUpdateService } from "./services/contactDetailsUpdate.service";
import { InputDto } from "./interfaces/contactDetailsUpdate.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { ContactUpdateConsumerService } from "./services/contactDetailsUpdateConsumer.service";

@Controller("/contacts-details-update/v1")
export class ContactDetailsUpdateController {
    constructor(
        private readonly contactDetailsUpdateService: ContactDetailsUpdateService,
        private readonly contactUpdateConsumerService: ContactUpdateConsumerService,
    ) {}

    @Post("/upload")
    @UseInterceptors(
        FileInterceptor("file", {
            dest: "uploads/",
        }),
    )
    async uploadSheet(
        @Query() queryParams: ContactDetailsUpdateParamDto,
        @UploadedFile() file: Express.Multer.File,
        @Req() req: Request,
    ) {
        const contactDetailsUpdateInput = {} as InputDto<ContactDetailsUpdateParamDto, Express.Multer.File>;
        contactDetailsUpdateInput.file = file;

        contactDetailsUpdateInput.params = queryParams;

        try {
            const uploadsDir = path.join(__dirname, ".", "uploads");
            if (!fs.existsSync(uploadsDir)) {
                fs.mkdirSync(uploadsDir);
            }
            const response = await this.contactDetailsUpdateService.uploadSheet(
                contactDetailsUpdateInput,
                req.headers["x-user-id"],
            );
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }
    @Get("/sendToQueue")
    async pushDataToQueue(@Query() query: ContactDetailsUpdateDto) {
        try {
            const response = await this.contactDetailsUpdateService.prepareAndPushDataToQueue(query);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CC001", MessageConstants.INTERNAL_ERROR, err));
        }
    }
}
