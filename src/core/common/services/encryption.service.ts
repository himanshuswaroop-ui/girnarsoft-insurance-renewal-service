import { Constants } from "src/config/constants/constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Injectable } from "@nestjs/common";
import { ILooseObject } from "src/helper/Utils";

@Injectable()
export class EncryptionService {
    constructor(
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyLogService: ThirdPartyApiLogService,
    ) {}

    public async getDecrypt(data: any, leadId: string): Promise<{ [key: string]: any }> {
        const query = [];
        for (const key in data) {
            if (Object.prototype.hasOwnProperty.call(data, key)) {
                query.push(data[key]);
            }
        }

        const reqBody = { data: query };

        const thirdPartyRequest: ThirdPartyPostDto = {
            apiName: Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.SERVICE.DECRYPTION.API_NAME,
            url:
                Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.SERVICE.DECRYPTION.URL,
            body: reqBody,
            leadId,
            thirdPartyApiLogService: this.thirdPartyLogService,
        };
        try {
            const apiResponse: ILooseObject = await this.thirdPartyUtility.post2(thirdPartyRequest); // post(thirdPartyRequest);
            if (apiResponse && apiResponse.data) {
                const output = {};

                for (const key in data) {
                    if (Object.prototype.hasOwnProperty.call(data, key) && apiResponse.data[data[key]]) {
                        output[key] = apiResponse.data[data[key]].decrypted;
                    }
                }

                return Promise.resolve(output);
            } else {
                return Promise.resolve({});
            }
        } catch (error) {
            return Promise.reject(error);
        }
    }

    public async getEncrypt(data: any, leadId: string) {
        const query = [];
        for (const key in data) {
            if (Object.prototype.hasOwnProperty.call(data, key)) {
                query.push(data[key]);
            }
        }
        const reqBody = { data: query };

        const thirdPartyRequest: ThirdPartyPostDto = {
            apiName: Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.SERVICE.ENCRYPTION.API_NAME,
            url:
                Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.SERVICE.ENCRYPTION.URL,
            body: reqBody,
            leadId,
            thirdPartyApiLogService: this.thirdPartyLogService,
        };
        try {
            const apiResponse: ILooseObject = await this.thirdPartyUtility.post2(thirdPartyRequest);

            if (apiResponse && apiResponse.data) {
                const output = {};
                let i = 0;
                for (const key in data) {
                    if (Object.prototype.hasOwnProperty.call(data, key) && apiResponse.data[i]) {
                        output[key] = apiResponse.data[i];
                        ++i;
                    }
                }

                return Promise.resolve(output);
            } else {
                return Promise.resolve({});
            }
        } catch (error) {
            return Promise.reject(error);
        }
    }

    public async getEncryptWithMasked(
        data: any,
        leadId: string,
    ): Promise<{ [key: string]: { encrypted: string; masked: string } }> {
        const query = [];
        for (const key in data) {
            if (Object.prototype.hasOwnProperty.call(data, key)) {
                query.push(data[key]);
            }
        }
        const thirdPartyRequest: ThirdPartyPostDto = {
            apiName: Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.SERVICE.ENCRYPTION_V3.API_NAME,
            url:
                Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.ENCRYPTION_DECRYPTION.SERVICE.ENCRYPTION_V3.URL,
            body: { data: query },
            leadId,
            thirdPartyApiLogService: this.thirdPartyLogService,
        };
        try {
            const apiResponse: ILooseObject = await this.thirdPartyUtility.post2(thirdPartyRequest);
            if (apiResponse && apiResponse.data) {
                const output: { [key: string]: { encrypted: string; masked: string } } = {};
                let i = 0;
                for (const key in data) {
                    if (Object.prototype.hasOwnProperty.call(data, key) && apiResponse.data[i]) {
                        output[key] = {
                            encrypted: apiResponse.data[i].ecrypted || apiResponse.data[i].encrypted,
                            masked: apiResponse.data[i].masked,
                        };
                        ++i;
                    }
                }
                return Promise.resolve(output);
            }
            return Promise.resolve({});
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
