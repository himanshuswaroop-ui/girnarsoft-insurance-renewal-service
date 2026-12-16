import { Controller, Get, Inject, UseFilters } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { HttpExceptionFilter } from "./filters/httpException.filter";
@Controller()
@UseFilters(HttpExceptionFilter)
export class AppController {
    constructor(@Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger) {}

    @Get("/serverHealth")
    serverHealth(): any {
        return { status: "Server Health : OK" };
    }
}
