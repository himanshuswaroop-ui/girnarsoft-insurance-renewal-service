import { Injectable } from "@nestjs/common";
import { Request } from "express";
import { Constants } from "../config/constants/constants";
import { v4 as uuidv4 } from "uuid";
import _ from "lodash";
@Injectable()
export class CorrelationUtility {
    public static setId(req: Request) {
        if (
            req.rawHeaders &&
            !_.find(req.rawHeaders, (header: string) => {
                return header === Constants.CORRELATION_ID_HEADER;
            })
        ) {
            req.headers[Constants.CORRELATION_ID_HEADER] = uuidv4();
        } else {
            if (req.headers && req.headers[Constants.CORRELATION_ID_HEADER.toLowerCase()]) {
                const correlationId: any = req.headers[Constants.CORRELATION_ID_HEADER.toLowerCase()];
                delete req.headers[Constants.CORRELATION_ID_HEADER.toLowerCase()];
                req.headers[Constants.CORRELATION_ID_HEADER] = correlationId;
            }
        }
    }

    public static getId(req: Request) {
        if (req.headers && req.headers[Constants.CORRELATION_ID_HEADER]) {
            return req.headers[Constants.CORRELATION_ID_HEADER];
        } else {
            return uuidv4();
        }
    }

    public static getId2() {
        return uuidv4();
    }
}
