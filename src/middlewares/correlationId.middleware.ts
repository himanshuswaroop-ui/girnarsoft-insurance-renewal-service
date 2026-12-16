import { Inject, Injectable, NestMiddleware } from "@nestjs/common";
import { NextFunction, Request, Response } from "express";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { CorrelationUtility } from "../lib/correlationIdUtility.lib";

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
    constructor(@Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger) {}

    use(req: Request, res: Response, next: NextFunction) {
        this.logger.info("In Correlation Id Middleware");
        CorrelationUtility.setId(req);
        next();
    }
}
