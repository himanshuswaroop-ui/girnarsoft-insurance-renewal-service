import { Injectable } from "@nestjs/common";
import { RenewalNoticeCommonUploaderService } from "./renewalNoticeCommonUploader.service";
import { Constants } from "src/config/constants/constants";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import fs from "fs";
import path from "path";
import { RenewalNoticeRepository } from "../../repositories/renewalNoticeModule.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { IAdditionalRnData } from "../../interfaces/renewalNoticeModule.interface";

@Injectable()
export class RenewalNoticePdfUploaderService extends RenewalNoticeCommonUploaderService {
    constructor(
        s3UtilityService: S3UtilityService,
        configRepository: ConfigRepository,
        renewalNoticeRepository: RenewalNoticeRepository,
    ) {
        super(s3UtilityService, configRepository, renewalNoticeRepository);
    }

    async saveRenewalNoticeToLocalStorage(req: any) {
        try {
            const files = req.files;
            const STORAGE_DIR = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_BASE_DIRECTORY + "saved";
            if (!fs.existsSync(STORAGE_DIR)) {
                fs.mkdirSync(STORAGE_DIR, { recursive: true });
            }

            const saveFilesPromises = files.map((file) => {
                const sourcePath = file.path;
                const destinationPath = path.join(STORAGE_DIR, file.originalname);

                return new Promise((resolve, reject) => {
                    fs.copyFile(sourcePath, destinationPath, (err) => {
                        if (err) {
                            reject(err);
                        } else {
                            fs.unlink(sourcePath, (unlinkErr) => {
                                if (unlinkErr) {
                                    reject(unlinkErr);
                                } else {
                                    resolve(true);
                                }
                            });
                        }
                    });
                });
            });

            await Promise.all(saveFilesPromises);
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNPUS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async uploadExtractedRenewalNotice(rnData: any) {
        try {
            const baseDirectory = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_BASE_DIRECTORY;
            const pathLevelOne = baseDirectory + "saved";
            fs.chmodSync(pathLevelOne, Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_BASE_DIRECTORY_PERMISSION);

            const levelOneDirectory = fs.readdirSync(pathLevelOne);

            for (const file of levelOneDirectory) {
                try {
                    const filePath = `${pathLevelOne}/${file}`;

                    // Generate s3 url
                    const timestamp = new Date()
                        .toISOString()
                        .replace(/[-:.T_]/g, "")
                        .slice(0, 14);
                    const newFileName = file.replace(/[^a-zA-Z0-9_.-]/g, "").replace(/(\.pdf)$/i, `${timestamp}$1`);
                    const s3Creds = {
                        key: `${Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLParentFolder}/${newFileName}`,
                        bucketName: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLBucket,
                    };
                    const s3Data: any = await this.s3UtilityService.uploadToS3(s3Creds, filePath, newFileName);
                    const s3Url = s3Data?.Location;
                    await this.prepareAndSaveData(rnData.params, s3Url, file, newFileName);

                    fs.unlinkSync(filePath);
                } catch (e) {
                    fs.unlinkSync(`${pathLevelOne}/${file}`);
                    continue;
                }
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNPUS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processData(request: any) {
        try {
            await this.saveRenewalNoticeToLocalStorage(request);
            await this.uploadExtractedRenewalNotice(request);
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNPUS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async prepareAndSaveData(rnData: any, s3Url: string, fileName?: string, formattedFileName?: string) {
        try {
            const insertDocument: IAdditionalRnData = {
                insurer_id: rnData?.insurer_id,
                insurer_name: Constants.INSURER_IDS_MAPPING[rnData?.insurer_id],
                broker_name: Constants.BROKER_NAME_MAPPING[rnData.broker_id],
                broker_id: rnData?.broker_id,
                business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE[rnData?.business_type],
                itms_flag: rnData?.itms_flag,
                file_type: rnData?.file_type,
                file_name: fileName,
                formatted_file_name: formattedFileName,
                cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.NEW,
                status: Constants.RENEWAL_NOTICE_SHEET_STATUS.SUCCESS,
                retry: 0,
                s3_url: s3Url,
                rn_month: rnData.rn_month,
                rn_year: rnData.rn_year,
            };
            const res = await this.saveRenewalNotice([insertDocument]);
            return res;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNPUS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
