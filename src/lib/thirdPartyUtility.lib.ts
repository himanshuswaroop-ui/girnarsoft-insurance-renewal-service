import Axios from "axios";
import { HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import { Request } from "express";
import { HttpService } from "@nestjs/axios";
import { lastValueFrom } from "rxjs";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import moment = require("moment-timezone");
moment.tz.setDefault("Asia/Calcutta");
import { Constants } from "../config/constants/constants";
import { CorrelationUtility } from "../lib/correlationIdUtility.lib";
import { ThirdPartyGetDto, ThirdPartyPatchDto, ThirdPartyPostDto, ThirdPartyPutDto } from "./dto/thirdParty.dto";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "./responseFormatter.lib";

@Injectable()
export class ThirdPartyUtility {
    constructor(@Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger) {}

    // TEMP DIAGNOSTIC: log heap + apiName right after a third-party response is buffered, so the API
    // that balloons the heap is identifiable in the logs just before an OOM. Only emits when heap is
    // already elevated (>=300MB) to stay silent during normal operation. Logging only — no behavior change.
    private logPostResponseHeap(apiName: string): void {
        try {
            const mem = process.memoryUsage();
            const heapUsedMB = Math.round(mem.heapUsed / 1024 / 1024);
            if (heapUsedMB >= 300) {
                this.logger.warn("HEAP_MONITOR [thirdParty:afterResponse]", {
                    apiName,
                    heapUsed: `${heapUsedMB}MB`,
                    rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
                });
            }
        } catch (e) {
            // never let diagnostic logging affect the third-party call result
        }
    }

    async get2(requestParams: ThirdPartyGetDto): Promise<any> {
        const startTime = Date.now();
        this.logger.info("In ThirdPartyUtility:get()...");
        let log: any = null;
        try {
            const timeout = requestParams.timeout ? requestParams.timeout : Constants.THIRD_PARTY_API_TIMEOUT;
            log = await requestParams.thirdPartyApiLogService.createLog(
                requestParams.apiName,
                Constants.THIRD_PARTY_APIS.METHODS.GET,
                requestParams.url,
                requestParams.headers,
                requestParams.body,
                {},
                requestParams.leadId,
                requestParams.moduleName,
            );
            const requestOptions: any = {
                timeout,
                params: requestParams.body,
                headers: this.prepareHeaders2(requestParams.headers),
            };

            if (requestParams?.responseType) {
                requestOptions.responseType = requestParams.responseType;
            }

            const { data, status } = await lastValueFrom(new HttpService().get(requestParams.url, requestOptions));
            this.logPostResponseHeap(requestParams.apiName);
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: Constants.DISABLE_RESPONSE_DATA_LOGGING ? null : JSON.stringify(data),
                responseTime: moment().toDate(),
                statusCode: status,
                timeTaken: Date.now() - startTime,
                isSuccess: true,
            });
            return data;
        } catch (err) {
            this.logger.error("ThirdPartyUtility ~ get2 ~ err:", err);
            if (err.code === "ECONNABORTED" || err.code === "ESOCKETTIMEDOUT") {
                await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                    response: MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT,
                    responseTime: moment().toDate(),
                    statusCode: 500,
                    timeTaken: Date.now() - startTime,
                    isSuccess: false,
                });
                throw new HttpException(MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT, HttpStatus.REQUEST_TIMEOUT);
            }
            const data = err?.response?.data || err?.response || err;
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: JSON.stringify(data),
                responseTime: moment().toDate(),
                statusCode: 500,
                timeTaken: Date.now() - startTime,
                isSuccess: false,
            });
            throw new HttpException(err.response.data, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async post2(requestParams: ThirdPartyPostDto): Promise<any> {
        const startTime = Date.now();
        this.logger.info("In ThirdPartyUtility:post()...");
        let log: any = null;
        try {
            const timeout = requestParams.timeout ? requestParams.timeout : Constants.THIRD_PARTY_API_TIMEOUT;
            log = await requestParams.thirdPartyApiLogService.createLog(
                requestParams.apiName,
                Constants.THIRD_PARTY_APIS.METHODS.POST,
                requestParams.url,
                requestParams.headers,
                requestParams.body,
                {},
                requestParams.leadId,
                requestParams.moduleName,
            );
            const { data } = await lastValueFrom(
                new HttpService().post(requestParams.url, requestParams.body, {
                    timeout,
                    headers: this.prepareHeaders2(requestParams.headers),
                }),
            );
            this.logPostResponseHeap(requestParams.apiName);
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: Constants.DISABLE_RESPONSE_DATA_LOGGING ? null : JSON.stringify(data),
                responseTime: moment().toDate(),
                timeTaken: Date.now() - startTime,
                isSuccess: true,
            });
            return data;
        } catch (err) {
            this.logger.error("ThirdPartyUtility ~ post2 ~ err:", err);
            if (err.code === "ECONNABORTED" || err.code === "ESOCKETTIMEDOUT") {
                await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                    response: MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT,
                    responseTime: moment().toDate(),
                    statusCode: 500,
                    timeTaken: Date.now() - startTime,
                    isSuccess: false,
                });
                throw new HttpException(MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT, HttpStatus.REQUEST_TIMEOUT);
            }
            const data = err?.response?.data || err?.response || err;
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: JSON.stringify(data),
                responseTime: moment().toDate(),
                statusCode: 500,
                timeTaken: Date.now() - startTime,
                isSuccess: false,
            });
            throw new HttpException(err.response.data, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async put(requestParams: ThirdPartyPutDto): Promise<any> {
        const startTime = Date.now();
        this.logger.info("In ThirdPartyUtility:put()...");
        let log: any = null;
        try {
            const timeout = requestParams.timeout ? requestParams.timeout : Constants.THIRD_PARTY_API_TIMEOUT;
            log = await requestParams.thirdPartyApiLogService.createLog(
                requestParams.apiName,
                Constants.THIRD_PARTY_APIS.METHODS.PUT,
                requestParams.url,
                requestParams.headers,
                requestParams.body,
                {},
                requestParams.leadId,
                requestParams.moduleName,
            );
            const { data } = await lastValueFrom(
                new HttpService().put(requestParams.url, requestParams.body, {
                    timeout,
                    headers: this.prepareHeaders2(requestParams.headers),
                }),
            );
            this.logPostResponseHeap(requestParams.apiName);
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: Constants.DISABLE_RESPONSE_DATA_LOGGING ? null : JSON.stringify(data),
                responseTime: moment().toDate(),
                timeTaken: Date.now() - startTime,
                isSuccess: true,
            });
            return data;
        } catch (err) {
            this.logger.error("ThirdPartyUtility ~ put ~ err:", err);
            if (err.code === "ECONNABORTED" || err.code === "ESOCKETTIMEDOUT") {
                await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                    response: MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT,
                    responseTime: moment().toDate(),
                    statusCode: 500,
                    timeTaken: Date.now() - startTime,
                    isSuccess: false,
                });
                throw new HttpException(MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT, HttpStatus.REQUEST_TIMEOUT);
            }
            const data = err?.response?.data || err?.response || err;
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: JSON.stringify(data),
                responseTime: moment().toDate(),
                statusCode: 500,
                timeTaken: Date.now() - startTime,
                isSuccess: false,
            });
            throw new HttpException(err.response.data, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async patch(requestParams: ThirdPartyPatchDto): Promise<any> {
        const startTime = Date.now();
        this.logger.info("In ThirdPartyUtility:patch()...");
        let log: any = null;
        try {
            const timeout = requestParams.timeout ? requestParams.timeout : Constants.THIRD_PARTY_API_TIMEOUT;
            log = await requestParams.thirdPartyApiLogService.createLog(
                requestParams.apiName,
                Constants.THIRD_PARTY_APIS.METHODS.PATCH,
                requestParams.url,
                requestParams.headers,
                requestParams.body,
                {},
                requestParams.leadId,
                requestParams.moduleName,
            );
            const { data } = await lastValueFrom(
                new HttpService().patch(requestParams.url, requestParams.body, {
                    timeout,
                    headers: this.prepareHeaders2(requestParams.headers),
                }),
            );
            this.logPostResponseHeap(requestParams.apiName);
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: Constants.DISABLE_RESPONSE_DATA_LOGGING ? null : JSON.stringify(data),
                responseTime: moment().toDate(),
                timeTaken: Date.now() - startTime,
                isSuccess: true,
            });
            return data;
        } catch (err) {
            this.logger.error("ThirdPartyUtility ~ patch ~ err:", err);
            if (err.code === "ECONNABORTED" || err.code === "ESOCKETTIMEDOUT") {
                await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                    response: MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT,
                    responseTime: moment().toDate(),
                    statusCode: 500,
                    timeTaken: Date.now() - startTime,
                    isSuccess: false,
                });
                throw new HttpException(MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT, HttpStatus.REQUEST_TIMEOUT);
            }
            const data = err?.response?.data || err?.response || err;
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: JSON.stringify(data),
                responseTime: moment().toDate(),
                statusCode: 500,
                timeTaken: Date.now() - startTime,
                isSuccess: false,
            });
            throw new HttpException(err.response.data, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    private prepareHeaders(req: Request, headers: any, options: any): any {
        if (!headers) {
            headers = {};
        }
        if (!headers["content-type"]) {
            headers["content-type"] = "application/json";
        }
        if (!headers["x-user-id"]) {
            if ("x-user-id" in req?.headers) {
                headers["x-user-id"] = req.headers["x-user-id"];
            }
        }
        headers[Constants.CORRELATION_ID_HEADER] = CorrelationUtility.getId(req);
        return headers;
    }

    private prepareHeaders2(headers: any): any {
        if (!headers) {
            headers = {
                "content-type": "application/json",
            };
        }
        headers[Constants.CORRELATION_ID_HEADER] = CorrelationUtility.getId2();
        return headers;
    }

    async downloadRnFile(requestParams: ThirdPartyGetDto): Promise<any> {
        const startTime = Date.now();
        this.logger.info("In ThirdPartyUtility:get()...");
        let log: any = null;
        try {
            const timeout = requestParams.timeout ? requestParams.timeout : Constants.THIRD_PARTY_API_TIMEOUT;
            log = await requestParams.thirdPartyApiLogService.createLog(
                requestParams.apiName,
                Constants.THIRD_PARTY_APIS.METHODS.GET,
                requestParams.url,
                requestParams.headers,
                requestParams.body,
                {},
                requestParams.leadId,
                requestParams.moduleName,
            );
            const { data, status } = await lastValueFrom(
                new HttpService().get(requestParams.url, {
                    timeout,
                    params: requestParams.body,
                    headers: this.prepareHeaders2(requestParams.headers),
                    responseType: "arraybuffer",
                }),
            );
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: Constants.DISABLE_RESPONSE_DATA_LOGGING ? null : JSON.stringify(data),
                responseTime: moment().toDate(),
                statusCode: status,
                timeTaken: Date.now() - startTime,
                isSuccess: true,
            });

            return data;
        } catch (err) {
            this.logger.error("ThirdPartyUtility ~ writeFile ~ err:", err);
            if (err.code === "ECONNABORTED" || err.code === "ESOCKETTIMEDOUT") {
                await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                    response: MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT,
                    responseTime: moment().toDate(),
                    statusCode: 500,
                    timeTaken: Date.now() - startTime,
                    isSuccess: false,
                });
                throw new HttpException(MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT, HttpStatus.REQUEST_TIMEOUT);
            }
            const data = err?.response?.data || err?.response || err;
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: JSON.stringify(data),
                responseTime: moment().toDate(),
                statusCode: 500,
                timeTaken: Date.now() - startTime,
                isSuccess: false,
            });
            throw new HttpException(data, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async postDoc(requestParams: ThirdPartyPostDto): Promise<any> {
        const startTime = Date.now();
        this.logger.info("In ThirdPartyUtility:postDoc()...");
        let log: any = null;
        try {
            const timeout = requestParams.timeout ? requestParams.timeout : Constants.THIRD_PARTY_API_TIMEOUT;
            log = await requestParams.thirdPartyApiLogService.createLog(
                requestParams.apiName,
                Constants.THIRD_PARTY_APIS.METHODS.POST,
                requestParams.url,
                requestParams.headers,
                "requestParams.body",
                {},
                requestParams.leadId,
                requestParams.moduleName,
            );
            const { data } = await lastValueFrom(
                new HttpService().post(requestParams.url, requestParams.body, {
                    timeout,
                    headers: this.prepareHeaders2(requestParams.headers),
                }),
            );
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: Constants.DISABLE_RESPONSE_DATA_LOGGING ? null : JSON.stringify(data),
                responseTime: moment().toDate(),
                timeTaken: Date.now() - startTime,
                isSuccess: true,
            });
            return data;
        } catch (err) {
            this.logger.error("ThirdPartyUtility ~ postDoc ~ err:", err);
            if (err.code === "ECONNABORTED" || err.code === "ESOCKETTIMEDOUT") {
                await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                    response: MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT,
                    responseTime: moment().toDate(),
                    statusCode: 500,
                    timeTaken: Date.now() - startTime,
                    isSuccess: false,
                });
                throw new HttpException(MessageConstants.THIRD_PARTY_SERVICE_TIMEOUT, HttpStatus.REQUEST_TIMEOUT);
            }
            const data = err?.response?.data || err?.response || err;
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: JSON.stringify(data),
                responseTime: moment().toDate(),
                statusCode: 500,
                timeTaken: Date.now() - startTime,
                isSuccess: false,
            });
            throw new HttpException(err.response.data, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async getDoc(requestParams: ThirdPartyGetDto): Promise<any> {
        const startTime = Date.now();
        this.logger.info("In ThirdPartyUtility: getDoc()...");
        let log: any = null;
        try {
            log = await requestParams.thirdPartyApiLogService.createLog(
                requestParams.apiName,
                Constants.THIRD_PARTY_APIS.METHODS.GET,
                requestParams.url,
                requestParams.headers,
                requestParams.body,
                {},
                requestParams.leadId,
                requestParams.moduleName,
            );
            const respData = await Axios({
                method: `${Constants.THIRD_PARTY_APIS.METHODS.GET}`,
                url: requestParams.url,
                responseType: "stream",
                headers: this.prepareHeaders2(requestParams.headers),
                params: requestParams.body,
            });
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: Constants.DISABLE_RESPONSE_DATA_LOGGING ? null : "Doc response received",
                responseTime: moment().toDate(),
                statusCode: 200,
                timeTaken: Date.now() - startTime,
                isSuccess: true,
            });
            return respData;
        } catch (err) {
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: JSON.stringify(err),
                responseTime: moment().toDate(),
                timeTaken: Date.now() - startTime,
                isSuccess: false,
            });
            const errorMessage = err.message ? err.message : err.response.data;
            throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    async getDocWithPostHttpMethod(requestParams: ThirdPartyPostDto): Promise<any> {
        const startTime = Date.now();
        this.logger.info("In ThirdPartyUtility: postDoc()...");
        let log: any = null;
        try {
            log = await requestParams.thirdPartyApiLogService.createLog(
                requestParams.apiName,
                Constants.THIRD_PARTY_APIS.METHODS.POST,
                requestParams.url,
                requestParams.headers,
                requestParams.body,
                {},
                requestParams.leadId,
                requestParams.moduleName,
            );
            const respData = await Axios({
                method: `${Constants.THIRD_PARTY_APIS.METHODS.POST}`,
                url: requestParams.url,
                responseType: "stream",
                headers: this.prepareHeaders2(requestParams.headers),
                data: requestParams.body,
            });
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: Constants.DISABLE_RESPONSE_DATA_LOGGING ? null : "Doc response received",
                responseTime: moment().toDate(),
                statusCode: 200,
                timeTaken: Date.now() - startTime,
                isSuccess: true,
            });
            return respData;
        } catch (err) {
            await requestParams.thirdPartyApiLogService.updateLog(log._id, {
                response: JSON.stringify(err),
                responseTime: moment().toDate(),
                timeTaken: Date.now() - startTime,
                isSuccess: false,
            });
            const errorMessage = err.message ? err.message : err.response.data;
            throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }
}
