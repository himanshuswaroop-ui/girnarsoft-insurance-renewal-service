import { Request } from "express";
import { ThirdPartyApiLogService } from "../common/outboundLog/thirdPartyApilog.service";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import moment = require("moment-timezone");
moment.tz.setDefault("Asia/Calcutta");
import { Inject, Injectable } from "@nestjs/common";
import { ValidationUtility } from "./validationUtility.lib";

@Injectable()
export class ThirdPartyRequestFormatter {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    prepareRequest(req: Request, apiName: string, url: string, options: any): any {
        this.logger.info("In ThirdPartyRequestFormatter:prepareRequest()...");
        const apiRequest: any = {
            thirdPartyApiLogService: this.thirdPartyApiLogService,
            apiName,
            url,
            body: req.body,
            headers: !ValidationUtility.isEmpty(options.headers) ? options.headers : {},
            options: {},
        };
        return apiRequest;
    }

    prepareUrl(req: Request, baseUrl: string, serviceUrl: string): any {
        this.logger.info("In ThirdPartyRequestFormatter:prepareUrl()...");
        const url: string = baseUrl + serviceUrl + this.getRequestUrlParams(req) + this.getRequestQueryParams(req);
        return url;
    }

    getRequestUrlParams(req: Request) {
        this.logger.info("In ThirdPartyRequestFormatter:getRequestUrlParams()...");
        let params = "";
        const paramCount: number = Object.keys(req.params).length;
        if (req && paramCount > 0) {
            for (const param in req.params) {
                if (req.params[param]) {
                    params += "/" + req.params[param];
                }
            }
        }
        return params;
    }

    getRequestQueryParams(req: Request) {
        this.logger.info("In ThirdPartyRequestFormatter:getRequestQueryParams()...");
        let queryParams = "";
        const queryParamCount: number = Object.keys(req.query).length;
        if (req && queryParamCount > 0) {
            let paramCount = 0;
            queryParams += "?";
            for (const queryParam in req.query) {
                if (req.query[queryParam]) {
                    paramCount++;
                    queryParams +=
                        queryParam + "=" + req.query[queryParam] + (paramCount !== queryParamCount ? "&" : "");
                }
            }
        }
        return queryParams;
    }
}
