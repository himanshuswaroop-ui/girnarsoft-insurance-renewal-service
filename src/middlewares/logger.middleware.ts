import { Inject, Injectable, NestMiddleware } from "@nestjs/common";
import { NextFunction, Request, Response } from "express";
import { ApiLogService } from "../common/inboundLog/apiLog.service";
import { ApiLogDto } from "../common/inboundLog/apiLog.dto";
import moment = require("moment-timezone");
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";

@Injectable()
export class RequestLogger implements NestMiddleware {
    constructor(
        private readonly apiLogService: ApiLogService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async use(req: any, res: Response, next: NextFunction) {
        req.__startTime = Date.now();
        // TEMP DIAGNOSTIC: heap at the start of every incoming request (serverHealth is excluded
        // via app.module). Pairs with the [http:request:end] log in ResponseMiddleware so we can see
        // which endpoint balloons the heap — and which endpoint was running (start, no end) at an OOM.
        const memStart = process.memoryUsage();
        req.__startHeapUsedMB = Math.round(memStart.heapUsed / 1024 / 1024);
        this.logger.info("HEAP_MONITOR [http:request:start]", {
            method: req.method,
            url: req.originalUrl,
            heapUsed: `${req.__startHeapUsedMB}MB`,
            rss: `${Math.round(memStart.rss / 1024 / 1024)}MB`,
        });
        this.logger.http("Request Timestamp: %s %s %s %s", moment().format(), req.method, req.baseUrl, req.ip);
        const apiLogData: ApiLogDto = {
            apiName: req.path === "/" ? req.baseUrl : req.path,
            requestUrl: req.protocol + "://" + req.get("host") + req.originalUrl,
            requestMethod: req.method,
            requestProduct: req.body.productType,
            requestHeaders: req.headers,
            getRequestParams: JSON.parse(JSON.stringify(req.query)),
            postRequestParams: req.body,
            requestTime: moment().toDate(),
            source: "",
            subSource: "",
            timeTaken: 0,
            isSuccess: false,
            ip: req.ip || req.connection?.remoteAddress || "",
        };
        console.log("🚀 ~ url", req.originalUrl);
        const logData: any = await this.apiLogService.create(apiLogData);
        req.__apiLogRequestId = logData._id.toString();

        next();
    }
}
