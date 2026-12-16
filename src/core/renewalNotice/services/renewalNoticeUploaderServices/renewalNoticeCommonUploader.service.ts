import { Injectable } from "@nestjs/common";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import * as fs from "fs";
import { RenewalNoticeRepository } from "../../repositories/renewalNoticeModule.repository";
import { Constants } from "src/config/constants/constants";
import { IAdditionalRnData } from "../../interfaces/renewalNoticeModule.interface";
import { join } from "path";

@Injectable()
export class RenewalNoticeCommonUploaderService {
    constructor(
        readonly s3UtilityService: S3UtilityService,
        private configRepository: ConfigRepository,
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
    ) {}

    async getConfigFromDb(configName: string) {
        try {
            const configFindCondition = { config_name: configName };
            const [configData] = await this.configRepository.find(configFindCondition);
            return configData.config_value;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCUS001", MessageConstants.NO_CONFIG_FOUND, JSON.stringify(err)),
            );
        }
    }

    async saveRenewalNotice(data: IAdditionalRnData[]) {
        try {
            const response = this.renewalNoticeRepository.createMany(data);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCUS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async uploadExtractedRenewalNoticeFromSheet(fileDirectory: string, fileName: string) {
        try {
            const timestamp = new Date()
                .toISOString()
                .replace(/[-:.T_]/g, "")
                .slice(0, 14);
            const newFileName = fileName.replace(/[^a-zA-Z0-9_.-]/g, "").replace(/(\.pdf)$/i, `${timestamp}$1`);
            // const filePath = fileDirectory + "/" + fileName;
            const filePath = join(fileDirectory, fileName);
            const s3Creds = {
                key: `${Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLParentFolder}/${newFileName}`,
                bucketName: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLBucket,
            };
            const s3Data: any = await this.s3UtilityService.uploadToS3(s3Creds, filePath, newFileName);
            const resultObj = {
                status: true,
                s3Url: s3Data.Location,
                formattedFileName: newFileName,
            };
            fs.unlinkSync(filePath);
            return resultObj;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCUS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
