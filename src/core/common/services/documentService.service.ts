import * as fs from "fs-extra";
import * as stream from "stream";
import FormData from "form-data";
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
import { IDocumentUploadFileData, IGetDocumentWithDocId } from "../interfaces/IDocumentService";

@Injectable()
export default class DocumentAPIService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE;
    private readonly cookieToken = Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.COOKIE_TOKEN;
    private readonly headers = Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.HEADERS;

    /**
     * Function used to upload document on doc service
     * @param moduleName
     * @param filedata
     * @param leadId
     * @returns documentId
     */
    public async docServiceUpload(moduleName: string, filedata: IDocumentUploadFileData, leadId = ""): Promise<string> {
        try {
            const data = new FormData();
            data.append("document", fs.createReadStream(filedata.filePath));
            data.append("doc_owner_uuid", "owner");

            const headersObj = {
                ...this.headers,
                ...data.getHeaders(),
            };

            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.UPLOAD_DOC.API_NAME,
                url: this.baseUrl + this.tpServices.UPLOAD_DOC.URL,
                body: data,
                headers: headersObj,
                correlationId: "",
                leadId,
                moduleName,
            };
            const docUploadRes = await this.thirdPartyUtility.postDoc(thirdPartyRequest);

            if (docUploadRes?.data?.doc_id) {
                fs.unlinkSync(filedata.filePath);
                return Promise.resolve(docUploadRes.data.doc_id);
            }
            throw ResponseFormatter.getFormattedError(
                "DOS002",
                MessageConstants.INVALID_RESPONSE,
                JSON.stringify(docUploadRes),
            );
        } catch (err) {
            this.logger.error("DocumentAPIService ~ docServiceUpload ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DOS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    /**
     * Function used for getting document content, base64 if needed, and all details from documentId
     * @param moduleName
     * @param documentId
     * @param leadId
     * @param requireBase64
     * @returns
     */
    async getDoc(
        moduleName: string,
        documentId: string,
        leadId = "",
        requireBase64 = false,
    ): Promise<IGetDocumentWithDocId> {
        try {
            const documentDownloaded = await this.getDocumentWithDocId(moduleName, documentId, leadId);

            if (requireBase64) {
                documentDownloaded.base64 = await fs.readFile(documentDownloaded.filePath, { encoding: "base64" });
            }
            return Promise.resolve(documentDownloaded);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    /**
     * This function is used to get document with documentId
     * @param moduleName
     * @param documentId
     * @param leadId
     * @returns
     */
    public async getDocumentWithDocId(
        moduleName: string,
        documentId: string,
        leadId = "",
    ): Promise<IGetDocumentWithDocId> {
        try {
            const documentIdsAccessToken = await this.getDocumentIdsAccessToken(moduleName, documentId, leadId);
            const { file, extension } = await this.getDocumentFromDocumentService(
                moduleName,
                documentIdsAccessToken[0],
                leadId,
            );
            return Promise.resolve({
                filePath: file,
                fileExt: extension,
                base64: "",
            });
        } catch (err) {
            this.logger.error("DocumentAPIService ~ getDocumentWithDocId ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DOS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    /**
     * This function is used to get document ids access token
     * @param moduleName
     * @param documentId
     * @param leadId
     * @returns
     */
    public async getDocumentIdsAccessToken(moduleName: string, documentId: string, leadId: string): Promise<string[]> {
        try {
            const requestBody = {
                doc_ids: [documentId],
            };

            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.GET_ACCESS_TOKEN.API_NAME,
                url: this.baseUrl + this.tpServices.GET_ACCESS_TOKEN.URL,
                body: requestBody,
                correlationId: "",
                headers: this.headers,
                leadId,
                moduleName,
            };

            const response = await this.thirdPartyUtility.post2(thirdPartyRequest);

            if (response?.data?.docs) return Promise.resolve(response.data.docs);
            throw ResponseFormatter.getFormattedError(
                "DOS004",
                MessageConstants.INVALID_RESPONSE,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("DocumentAPIService ~ getDocumentIdsAccessToken ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DOS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    /**
     * This function is used to get document from document service
     * @param moduleName
     * @param documentAccessToken
     * @param leadId
     * @returns
     */
    async getDocumentFromDocumentService(moduleName: string, documentAccessToken: string, leadId: string) {
        try {
            const fileExtensions = {
                "image/jpeg": "jpeg",
                "image/jpg": "jpg",
                "image/png": "png",
                "application/pdf": "pdf",
                "text/plain": "txt",
                "text/html": "txt",
                "text/csv": "csv",
            };
            const requestHeaders = {
                Cookie: this.cookieToken,
            };

            const requestUrl = `${this.baseUrl}${this.tpServices.GET_DOCUMENT.URL}${documentAccessToken}`;

            const finished = promisify(stream.finished);
            const thirdPartyRequest: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.GET_DOCUMENT.API_NAME,
                url: requestUrl,
                body: "",
                correlationId: "",
                headers: requestHeaders,
                leadId,
                moduleName,
            };
            const response = await this.thirdPartyUtility.getDoc(thirdPartyRequest);

            await fs.promises.mkdir(Constants.DOWNLOAD_PATH, { recursive: true });
            const file = `${Constants.DOWNLOAD_PATH}${new Date().getTime()}.${
                fileExtensions[response.headers["content-type"]]
            }`;
            const fileWriteStream = fs.createWriteStream(`${file}`);
            response.data.pipe(fileWriteStream);
            await finished(fileWriteStream); // this is a Promise
            return Promise.resolve({ file, extension: fileExtensions[response.headers["content-type"]] });
        } catch (err) {
            console.log(err);
            return Promise.reject(err);
        }
    }

    async getDocumentStreamFromDocumentService(moduleName: string, documentAccessToken: string, leadId: string) {
        const requestUrl = `${this.baseUrl}${this.tpServices.GET_DOCUMENT.URL}${documentAccessToken}`;
        return this.getDocumentStream(moduleName, requestUrl, leadId);
    }

    async getDocumentStreamFromDocumentServiceUrl(moduleName: string, documentUrl: string, leadId: string) {
        return this.getDocumentStream(moduleName, documentUrl, leadId);
    }

    private async getDocumentStream(moduleName: string, requestUrl: string, leadId: string) {
        const fileExtensions = {
            "image/jpeg": "jpeg",
            "image/jpg": "jpg",
            "image/png": "png",
            "application/pdf": "pdf",
            "text/plain": "txt",
            "text/html": "txt",
            "text/csv": "csv",
        };
        const thirdPartyRequest: ThirdPartyGetDto = {
            thirdPartyApiLogService: this.thirdPartyApiLogService,
            apiName: this.tpServices.GET_DOCUMENT.API_NAME,
            url: requestUrl,
            body: "",
            correlationId: "",
            headers: { Cookie: this.cookieToken },
            leadId,
            moduleName,
        };
        const response = await this.thirdPartyUtility.getDoc(thirdPartyRequest);
        const contentType = response.headers["content-type"]?.split(";")[0]?.trim()?.toLowerCase();

        return {
            documentStream: response.data,
            extension: fileExtensions[contentType],
            contentType,
        };
    }
}
