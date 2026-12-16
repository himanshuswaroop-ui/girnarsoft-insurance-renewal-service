import * as fs from "fs-extra";
import * as stream from "stream";
import { promisify } from "util";
import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { Logger } from "winston";
import FormData from "form-data";
@Injectable()
export class PolicyReaderAPI {
    constructor(
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE;

    // async getMaskedPolicyDoc(moduleName: string, reqParams: any, leadId: string) {
    //     try {
    //         const finished = promisify(stream.finished);
    //         const thirdPartyRequest: ThirdPartyGetDto = {
    //             thirdPartyApiLogService: this.thirdPartyApiLogService,
    //             apiName: this.tpServices.POLICY_DOC_MASKING.API_NAME,
    //             url: this.baseUrl + this.tpServices.POLICY_DOC_MASKING.URL,
    //             body: reqParams,
    //             correlationId: "",
    //             leadId,
    //             moduleName,
    //         };
    //         const response = await this.thirdPartyUtility.getDoc(thirdPartyRequest);
    //         await fs.promises.mkdir(Constants.DOWNLOAD_PATH, { recursive: true });
    //         const fileName = `${leadId}_${new Date().getTime()}.pdf`;
    //         const file = `${Constants.DOWNLOAD_PATH}${fileName}`;
    //         const fileWriteStream = fs.createWriteStream(`${file}`);
    //         response.data.pipe(fileWriteStream);
    //         await finished(fileWriteStream); // this is a Promise
    //         return Promise.resolve({ filePath: file, fileName, extension: "pdf" });
    //     } catch (err) {
    //         this.logger.error("PolicyReaderAPI ~ getMaskedPolicyDoc ~ err:", err);
    //         if (err.code && err.message) {
    //             return Promise.reject(err);
    //         }
    //         return Promise.reject(
    //             ResponseFormatter.getFormattedError("PAR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
    //         );
    //     }
    // }

    async getMaskedPolicyDocWithPost(moduleName: string, reqParams: any, leadId: string) {
        try {
            const finished = promisify(stream.finished);
            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.POLICY_DOC_MASKING.API_NAME,
                url: this.baseUrl + this.tpServices.POLICY_DOC_MASKING.URL,
                body: reqParams,
                correlationId: "",
                leadId,
                moduleName,
            };
            const response = await this.thirdPartyUtility.getDocWithPostHttpMethod(thirdPartyRequest);
            await fs.promises.mkdir(Constants.DOWNLOAD_PATH, { recursive: true });
            const fileName = `${leadId}_${new Date().getTime()}.pdf`;
            const file = `${Constants.DOWNLOAD_PATH}${fileName}`;
            const fileWriteStream = fs.createWriteStream(`${file}`);
            response.data.pipe(fileWriteStream);
            await finished(fileWriteStream); // this is a Promise
            return Promise.resolve({ filePath: file, fileName, extension: "pdf" });
        } catch (err) {
            this.logger.error("PolicyReaderAPI ~ getMaskedPolicyDocWithPost ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PAR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async parsePolicyDocument(moduleName: string, reqParams: any, leadId: string, timeout?: number) {
        try {
            const reqData = new FormData();
            Object.keys(reqParams).forEach((key) => reqData.append(key, reqParams[key]));

            const headers = {
                ...Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.HEADERS,
                ...reqData.getHeaders(),
            };
            const parserParams: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.RENEWAL_DOC_POLICY_PARSER.API_NAME,
                url: this.baseUrl + this.tpServices.RENEWAL_DOC_POLICY_PARSER.URL,
                body: reqData,
                headers,
                leadId: leadId,
                moduleName,
                timeout: timeout ?? this.tpServices.RENEWAL_DOC_POLICY_PARSER.TIMEOUT,
            };
            const parsedData: any = await this.thirdPartyUtility.post2(parserParams);
            return parsedData;
        } catch (err) {
            this.logger.error("PolicyReaderAPI ~ getParsedNcbData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PAR002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
