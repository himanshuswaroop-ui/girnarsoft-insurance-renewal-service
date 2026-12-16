import {
    CallHandler,
    ExecutionContext,
    HttpException,
    HttpStatus,
    Inject,
    Injectable,
    NestInterceptor,
    Scope,
    UseFilters,
} from "@nestjs/common";
import { Observable } from "rxjs";
import { catchError, map } from "rxjs/operators";
import { Response } from "express";
import { MessageConstants } from "../config/constants/message.constants";
import { ResponseFormatter } from "../lib/responseFormatter.lib";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import moment = require("moment-timezone");
import { HttpExceptionFilter } from "../filters/httpException.filter";
import { ApiLogService } from "../common/inboundLog/apiLog.service";

@Injectable({ scope: Scope.REQUEST })
@UseFilters(HttpExceptionFilter)
export class ResponseMiddleware implements NestInterceptor {
    public constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private apiLogService: ApiLogService,
    ) {}

    intercept(context: ExecutionContext, callHandler: CallHandler): Observable<any> {
        const [req, res] = context.getArgs();
        return callHandler.handle().pipe(
            map((data: any) => {
                const respData: any = this.success(req, res, data);
                this.logger.http("Response Timestamp: %s %s %s %s", moment().format(), req.method, req.path, req.ip);
                this.logRequestEndHeap(req);
                this.apiLogService.updateApiLog(req, req.__apiLogRequestId, {
                    response: data,
                    responseTime: new Date(),
                    timeTaken: Date.now() - (req.__startTime || Date.now()),
                    isSuccess: true,
                });
                return respData;
            }),
            catchError((err) => {
                this.logRequestEndHeap(req);
                this.apiLogService.updateApiLog(req, req.__apiLogRequestId, {
                    response: err,
                    responseTime: new Date(),
                    timeTaken: Date.now() - (req.__startTime || Date.now()),
                    isSuccess: false,
                });
                throw new HttpException(err, HttpStatus.BAD_REQUEST);
            }),
        );
    }

    // TEMP DIAGNOSTIC: heap at the end of every incoming request, paired with [http:request:start].
    // deltaMB shows how much the heap grew during this request; the endpoint with a large delta (or a
    // start with no matching end before an OOM) is the one ballooning memory. serverHealth is skipped.
    private logRequestEndHeap(req: any): void {
        try {
            const url: string = req?.originalUrl || req?.path || "";
            if (url.includes("serverHealth")) {
                return;
            }
            const mem = process.memoryUsage();
            const heapUsedMB = Math.round(mem.heapUsed / 1024 / 1024);
            const startMB = req?.__startHeapUsedMB ?? heapUsedMB;
            this.logger.info("HEAP_MONITOR [http:request:end]", {
                method: req?.method,
                url,
                heapUsed: `${heapUsedMB}MB`,
                deltaMB: heapUsedMB - startMB,
                rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
                timeTakenMs: Date.now() - (req?.__startTime || Date.now()),
            });
        } catch (e) {
            // never let diagnostic logging break the response pipeline
        }
    }

    public success(req: any, res: Response, data: any): any {
        this.logger.info("In Success Response Handler...");

        let httpStatusCode: number;

        try {
            const newParams = { response: data };
            httpStatusCode = 200;
        } catch (err) {
            const errResponse: any = ResponseFormatter.getErrorResponseWithBody(
                500,
                "RF001",
                MessageConstants.SOMETHING_WENT_WRONG,
            );
            data = errResponse.body;
            httpStatusCode = errResponse.status;
        }

        res.status(httpStatusCode);
        return data;
    }
}
