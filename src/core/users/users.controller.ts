import { Body, Controller, Inject, Post, Scope, UseFilters } from "@nestjs/common";
import { HttpExceptionFilter } from "../../filters/httpException.filter";
import { AllExceptionsFilter } from "../../filters/allException.filter";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Request } from "express";
import { REQUEST } from "@nestjs/core";
import { UsersDto } from "./dto/users.dto";
import { UsersService } from "./services/users.service";

@Controller({
    scope: Scope.REQUEST,
    path: "/users",
})
@UseFilters(HttpExceptionFilter)
@UseFilters(AllExceptionsFilter)
export class UsersController {
    constructor(
        private usersService: UsersService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        @Inject(REQUEST) private request: Request,
    ) {}

    @Post("/login")
    async login(@Body() body: UsersDto) {
        try {
            return await this.usersService.processLogin(body);
        } catch (err) {
            this.logger.error("UsersController ~ login ~ err:", err);
            return Promise.reject(err);
        }
    }
}
