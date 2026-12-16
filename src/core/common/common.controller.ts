import { Controller, Inject, Scope, UseFilters } from "@nestjs/common";
import { HttpExceptionFilter } from "../../filters/httpException.filter";
import { AllExceptionsFilter } from "../../filters/allException.filter";
import { ConfigService } from "@nestjs/config";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Request } from "express";
import { REQUEST } from "@nestjs/core";

@Controller({
    scope: Scope.REQUEST,
})
@UseFilters(HttpExceptionFilter)
@UseFilters(AllExceptionsFilter)
export class CommonController {
    constructor(
        // private readonly appService: AppService,
        private configService: ConfigService,

        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        @Inject(REQUEST) private request: Request,
    ) {}
}
