import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Inject } from "@nestjs/common";
import { Request, Response } from "express";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import moment = require("moment-timezone");
import { ApiLogService } from "../common/inboundLog/apiLog.service";
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private apiLogService: ApiLogService,
    ) {}

    catch(exception: any, host: ArgumentsHost) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse<Response>();
        const request = ctx.getRequest();
        const status = exception.getStatus();
        const statusCode =
            exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
        const responseStatusCode =
            exception.response && exception.response.response && exception.response.response.statusCode
                ? exception.response.response.statusCode
                : null;
        const message = exception instanceof HttpException ? exception.message : "Internal server error";

        const devErrorResponse: any = {
            statusCode: responseStatusCode ? responseStatusCode : statusCode,
            timestamp: new Date().toISOString(),
            path: request.url,
            method: request.method,
            errorName: exception?.name,
            message: exception?.message,
            error: exception.response
                ? exception.response.response
                    ? exception.response.response
                    : exception.response
                : exception.response,
            stack: exception?.stack,
        };

        const prodErrorResponse: any = {
            statusCode: responseStatusCode ? responseStatusCode : statusCode,
            message,
            error: exception.response
                ? exception.response.response
                    ? exception.response.response
                    : exception.response
                : exception.response,
        };

        this.apiLogService.updateApiLog(request, request.__apiLogRequestId, {
            response: exception.response.response,
            responseTime: new Date(),
            statusCode: responseStatusCode,
            timeTaken: Date.now() - (request.__startTime || Date.now()),
            isSuccess: false,
        });
        this.logger.http(
            "Response Timestamp: %s %s %s %s",
            moment().format(),
            request.method,
            request.path,
            request.ip,
        );
        response.status(statusCode).json(process.env.NODE_ENV === "development" ? devErrorResponse : prodErrorResponse);
    }
}
