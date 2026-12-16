import * as mongoose from "mongoose";
import { AxiosRequestConfig } from "axios";

export interface ThirdPartyGetDto {
    thirdPartyApiLogService: any;
    apiName: string;
    url: string;
    body?: any;
    headers?: any;
    options?: any;
    correlationId?: string;
    leadId: string;
    timeout?: number; // in ms
    responseType?: AxiosRequestConfig["responseType"];
    moduleName?: string;
}

export interface ThirdPartyPostDto {
    thirdPartyApiLogService: any;
    apiName: string;
    url: string;
    body: any;
    headers?: any;
    options?: any;
    correlationId?: string;
    leadId: string;
    timeout?: number; // in ms
    moduleName?: string;
}

export interface ThirdPartyPutDto {
    thirdPartyApiLogService: any;
    apiName: string;
    url: string;
    body: any;
    headers?: any;
    options?: any;
    correlationId?: string;
    leadId: string;
    timeout?: number; // in ms
    moduleName?: string;
}
export interface ThirdPartyPatchDto {
    thirdPartyApiLogService: any;
    apiName: string;
    url: string;
    body: any;
    headers?: any;
    options?: any;
    correlationId?: string;
    leadId: string;
    timeout?: number; // in ms
    moduleName?: string;
}
