import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { RenewalNoticeCommonUploaderService } from "./renewalNoticeCommonUploader.service";
import { IAdditionalRnData, InputDto, IRnSheetRowData } from "../../interfaces/renewalNoticeModule.interface";
import { RenewalNoticeParamDto } from "../../dto/renewalNoticeModule.dto";
import { Constants } from "src/config/constants/constants";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import path, { join } from "path";
import * as xlsx from "xlsx";
import * as fs from "fs-extra";
import { RenewalNoticeSheetUploaderRepository } from "../../repositories/renewalNoticeSheetUploader.repository";
import { RenewalNoticeRepository } from "../../repositories/renewalNoticeModule.repository";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyGetDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import documentServiceUpload from "src/lib/documentServiceUtility.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { v4 as uuidv4 } from "uuid";

@Injectable()
export class RenewalNoticeSheetUploaderService extends RenewalNoticeCommonUploaderService {
    constructor(
        s3UtilityService: S3UtilityService,
        configRepository: ConfigRepository,
        renewalNoticeRepository: RenewalNoticeRepository,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private thirdPartyUtility: ThirdPartyUtility,
        private renewalNoticeSheetUploaderRepository: RenewalNoticeSheetUploaderRepository,
    ) {
        super(s3UtilityService, configRepository, renewalNoticeRepository);
    }

    async processAndSaveSheetData(reqData: InputDto<RenewalNoticeParamDto, Express.Multer.File>) {
        try {
            const file = reqData.files[0];
            if (!file) {
                throw ResponseFormatter.getFormattedError("RNSUS001", MessageConstants.FILE_NOT_FOUND);
            }

            const fileExtension = path.extname(file.originalname);
            if (fileExtension !== ".xlsx" && fileExtension !== ".xls") {
                throw ResponseFormatter.getFormattedError("RNSUS002", MessageConstants.INCORRECT_FILE_FORMAT);
            }
            const maxFileSizeMb = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_SHEET_MAX_FILE_SIZE_MB;
            if (file.size > maxFileSizeMb * 1024 * 1024) {
                throw ResponseFormatter.getFormattedError(
                    "RNSUS011",
                    `File is larger than ${maxFileSizeMb} MB. Please delete any empty or formatted rows below the data, or split the sheet, and upload again.`,
                );
            }
            await this.processDocument(file, reqData);
            return { message: "Success" };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        } finally {
            await this.deleteFiles(reqData.files);
        }
    }

    async processDocument(file: Express.Multer.File, reqData: InputDto<RenewalNoticeParamDto, Express.Multer.File>) {
        try {
            const configName = Constants.DB_CONFIG_KEYS.RENEWAL_NOTICE_INSURER_SHEET_MAPPING;
            const config = await this.getConfigFromDb(configName);
            const fileBuffer = await this.getFileBuffer(file.path);
            const sheetName = file.originalname;
            file.buffer = fileBuffer;
            // Read and row-check the sheet before storing it in doc service, so a rejected file is never uploaded
            const sheetData = this.readSheetRows(fileBuffer);
            const currDocId: string = await documentServiceUpload(file);
            await this.validateSheetData(sheetData, config, reqData.params);
            const insurerId = reqData.params.insurer_id;
            const preparedData: IRnSheetRowData[] = this.prepareSheetDataToSave(
                reqData,
                sheetData,
                insurerId,
                config,
                currDocId,
                sheetName,
            );
            const chunkSize = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_SHEET_SAVING_LIMIT;
            for (let j = 0; j < preparedData.length; j += chunkSize) {
                try {
                    const chunk = preparedData.slice(j, j + chunkSize);
                    const response = await this.renewalNoticeSheetUploaderRepository.createMany(chunk);
                } catch (e) {
                    console.log(e);
                    continue;
                }
            }
            return true;
        } catch (err) {
            console.log("estrdyfyuguhyhfghgkhvnb", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // Parses at most MAX_DATA_ROWS + 1 data rows (sheetRows), so an oversized sheet can't block the event loop.
    // The row count comes from the sheet's declared range ("!fullref" when truncated), which also counts rows
    // that only carry formatting, so a sheet with formatting dragged down to row 1M is rejected here.
    private readSheetRows(fileBuffer: Buffer): any[] {
        const maxDataRows = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_SHEET_MAX_DATA_ROWS;
        const workbook = xlsx.read(fileBuffer, { type: "buffer", sheetRows: maxDataRows + 2 });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const sheetRange = worksheet["!fullref"] || worksheet["!ref"];
        const totalRows = sheetRange ? xlsx.utils.decode_range(sheetRange).e.r + 1 : 0;
        if (totalRows > maxDataRows + 1) {
            const message =
                `Sheet has ${totalRows - 1} rows. Please upload a sheet with at most ${maxDataRows} rows. ` +
                "If your data has fewer rows, delete the empty or formatted rows below it and upload again.";
            throw ResponseFormatter.getFormattedError("RNSUS012", message);
        }
        // blankrows: false so empty rows inside the range don't become RN_26 records
        return xlsx.utils.sheet_to_json(worksheet, { header: 1, blankrows: false });
    }

    private async validateSheetData(sheetData: any, config: any, reqData: any) {
        try {
            const headers = sheetData[0] as string[];
            const mandatoryFields = Constants.RENEWAL_NOTICE_CONSTANTS.MANDATORY_SHEET_COLUMNS;
            headers.forEach((header, index) => (headers[index] = header.trim()));
            const currentInsurerSheetConfig = config[reqData.business_type].insurers[reqData.insurer_id];
            if (ValidationUtility.isEmpty(currentInsurerSheetConfig)) {
                throw ResponseFormatter.getFormattedError("RNSUS010", MessageConstants.NO_CONFIG_FOUND);
            }
            const keyNotPresent = [];
            for (const keyName in currentInsurerSheetConfig.properties) {
                if (Object.prototype.hasOwnProperty.call(currentInsurerSheetConfig.properties, keyName)) {
                    const keyValue = currentInsurerSheetConfig.properties[keyName];
                    if (!headers.includes(keyName) && mandatoryFields.includes(keyValue)) {
                        keyNotPresent.push(keyName);
                    }
                }
            }
            if (keyNotPresent.length > 0) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "RNSUS010",
                        `${keyNotPresent.toString()} is/are not present in sheet`,
                    ),
                );
            }
            return Promise.resolve(true);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    prepareSheetDataToSave(
        reqData: InputDto<RenewalNoticeParamDto, Express.Multer.File>,
        sheetData: any,
        insurerId: number,
        config: any,
        docId: string,
        sheetFileName: string,
    ) {
        const prepareFinalData = [];
        const totalFilesInSheet = sheetData.length - 1;
        if (totalFilesInSheet > 0) {
            const lob = reqData.params.business_type;
            const headers = sheetData[0] as string[];
            const rows = sheetData.slice(1);

            rows.forEach(async (row: any[]) => {
                const rowData: any = {};
                let insurerName: string;
                const insurer = config[lob].insurers[insurerId.toString()];

                if (insurer) {
                    headers.forEach((header, index) => {
                        header = header.trim();
                        if (insurer.properties[header]) {
                            insurerName = insurer.insurer_name;
                            rowData[insurer.properties[header]] = row[index] ? row[index] : "";
                        }
                    });
                }
                const prepareData: IRnSheetRowData = {
                    broker_name: Constants.BROKER_NAME_MAPPING[reqData.params.broker_id],
                    broker_id: reqData.params.broker_id,
                    itms_flag: reqData.params.itms_flag,
                    business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE[reqData.params.business_type],
                    insurer_name: insurerName,
                    insurer_id: insurerId,
                    file_type: reqData?.params?.file_type,
                    policy_number: rowData?.policyNumber,
                    registration_number: rowData?.registrationNumber,
                    insurer_rn_link: rowData?.insurerRnLink,
                    engine_number: rowData?.engineNumber,
                    chassis_number: rowData?.chassisNumber,
                    status: Constants.RENEWAL_NOTICE_SHEET_STATUS.NEW,
                    rn_year: reqData.params.rn_year,
                    rn_month: reqData.params.rn_month,
                    doc_id: docId,
                    sheet_name: sheetFileName,
                    total_files_in_sheet: totalFilesInSheet,
                    retry: 0,
                };
                if (!prepareData.policy_number && !prepareData.insurer_rn_link) {
                    prepareData.status = 2;
                    prepareData.error_message = MessageConstants.RENEWAL_NOTICE_ERROR.RN_26;
                    prepareData.error_code = "RN_26";
                } else if (!prepareData.policy_number) {
                    prepareData.status = 2;
                    prepareData.error_message = MessageConstants.RENEWAL_NOTICE_ERROR.RN_27;
                    prepareData.error_code = "RN_27";
                } else if (!prepareData.insurer_rn_link) {
                    prepareData.status = 2;
                    prepareData.error_message = MessageConstants.RENEWAL_NOTICE_ERROR.RN_28;
                    prepareData.error_code = "RN_28";
                }
                // Validation failures are permanent, keep them out of the retry picker
                if (prepareData.status === Constants.RENEWAL_NOTICE_SHEET_STATUS.FAILURE) {
                    prepareData.retry = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_RETRY_MAX_COUNT + 1;
                }
                prepareFinalData.push(prepareData);
            });
        }
        return prepareFinalData;
    }

    async getFileBuffer(filePath: string): Promise<Buffer> {
        return new Promise((resolve, reject) => {
            fs.readFile(filePath, (err, data) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(data);
                }
            });
        });
    }

    async deleteFiles(files: Express.Multer.File[]) {
        const deleteFilePromises = files.map((file) => {
            fs.unlink(file.path);
        });
    }

    async download(url: string, outputDir: string, leadId: string) {
        try {
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_DOWNLOAD_API_NAME,
                leadId,
                url,
                responseType: "arraybuffer",
            };
            const response = await this.thirdPartyUtility.downloadRnFile(params);
            // Validate that the file starts with '%PDF'
            const isPdf = response.slice(0, 4).toString() === "%PDF";
            if (!isPdf) {
                throw new HttpException("The downloaded file is not a valid PDF.", HttpStatus.UNPROCESSABLE_ENTITY);
            }

            let fileName = url.split("/").pop();
            fileName = fileName.replace(/\s/g, "");
            const timestamp = Number(new Date());
            const uuid = uuidv4().replace(/-/g, "");
            fileName = `${fileName}_${timestamp}_${uuid}.pdf`;
            const filePath = join(outputDir, fileName);
            await fs.writeFile(filePath, response);
            return fileName;
        } catch (err) {
            console.log("Error in download:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processRnSheetEntries() {
        try {
            const options: any = {};
            options.limit = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PROCESSING_LIMIT;
            const findCondition = {
                $or: [
                    { status: Constants.RENEWAL_NOTICE_SHEET_STATUS.NEW },
                    {
                        status: Constants.RENEWAL_NOTICE_SHEET_STATUS.FAILURE,
                        retry: { $lte: Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_RETRY_MAX_COUNT },
                    },
                ],
            };
            const renewalNoticeData = await this.renewalNoticeSheetUploaderRepository.find(findCondition, options);
            if (!renewalNoticeData.length) {
                return true;
            }

            // Claim the picked rows before downloading so an overlapping run does not re-pick them
            const pickedIds = renewalNoticeData.map((rnData) => rnData._id);
            await this.renewalNoticeSheetUploaderRepository.updateMany(
                { _id: { $in: pickedIds } },
                { status: Constants.RENEWAL_NOTICE_SHEET_STATUS.IN_PROGRESS },
            );

            const failedUpdates = [];
            const successSheetDataIds = [];
            const masterData = [];

            // download Renewal Notice sequentially with a small delay
            for (const rnData of renewalNoticeData) {
                try {
                    const { rnMasterData, sheetDataId } = await this.downloadPdfProcess(rnData);
                    successSheetDataIds.push(sheetDataId);
                    masterData.push(rnMasterData);
                } catch (err) {
                    const { sheetDataId, error_message, error_code } = err;
                    failedUpdates.push({ sheetDataId, error_message, error_code, retry: (rnData.retry || 0) + 1 });
                }

                // Add delay between processing two leads (random delay between 1-3 seconds)
                const randomDelay = Math.floor(Math.random() * 2000) + 1000; // Random between 1000-3000ms
                await new Promise((resolve) => setTimeout(resolve, randomDelay));
            }

            if (successSheetDataIds.length) {
                await this.renewalNoticeSheetUploaderRepository.updateMany(
                    { _id: { $in: successSheetDataIds } },
                    { status: Constants.RENEWAL_NOTICE_SHEET_STATUS.SUCCESS },
                );
            }

            // Updating status, error message and retry count for failed records
            if (failedUpdates.length) {
                await Promise.all(
                    failedUpdates.map(({ sheetDataId, error_message, error_code, retry }) =>
                        this.renewalNoticeSheetUploaderRepository.updateOne(
                            { _id: sheetDataId },
                            {
                                $set: {
                                    status: Constants.RENEWAL_NOTICE_SHEET_STATUS.FAILURE,
                                    error_message: error_message,
                                    error_code: error_code,
                                    retry: retry,
                                },
                            },
                        ),
                    ),
                );
            }
            await this.saveRenewalNotice(masterData);

            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async downloadPdfProcess(renewalNoticeData: IRnSheetRowData) {
        try {
            const renewalNoticeUrl = renewalNoticeData.insurer_rn_link;
            // const outputDir = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_BASE_DIRECTORY + "download";
            const outputDir = Constants.DOWNLOAD_PATH;
            if (!fs.existsSync(outputDir)) {
                fs.mkdirSync(outputDir, { recursive: true });
            }
            let downloadResponse;
            if (renewalNoticeUrl) {
                try {
                    downloadResponse = await this.download(renewalNoticeUrl, outputDir, renewalNoticeData._id);
                } catch (err) {
                    throw new Error(MessageConstants.RENEWAL_NOTICE_ERROR.RN_29);
                }
            }
            const s3Response = await this.uploadExtractedRenewalNoticeFromSheet(outputDir, downloadResponse);
            const prepareResponse = await this.prepareData(renewalNoticeData, s3Response, downloadResponse);

            return Promise.resolve({ rnMasterData: prepareResponse, sheetDataId: renewalNoticeData._id });
        } catch (err) {
            console.error("Error caught:", err.message);
            let error_message, error_code;
            if (err.message === MessageConstants.RENEWAL_NOTICE_ERROR.RN_29) {
                error_message = MessageConstants.RENEWAL_NOTICE_ERROR.RN_29;
                error_code = "RN_29";
            } else {
                error_message = err.message || "Failed in processing sheet Renewal Notice";
                error_code = "RN_30";
            }
            return Promise.reject({
                sheetDataId: renewalNoticeData._id,
                error_message,
                error_code,
            });
        }
    }

    async markStuckSheetEntriesAsFailed(stuckBefore: Date) {
        try {
            const condition = {
                status: Constants.RENEWAL_NOTICE_SHEET_STATUS.IN_PROGRESS,
                updatedAt: { $lte: stuckBefore },
            };
            const updateObj = {
                $set: { status: Constants.RENEWAL_NOTICE_SHEET_STATUS.FAILURE },
                $inc: { retry: 1 },
            };
            const updatedResp = await this.renewalNoticeSheetUploaderRepository.updateMany(condition, updateObj);
            return updatedResp;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async prepareData(rnData: IRnSheetRowData, s3Response: any, fileName: string) {
        try {
            const insertDocument: IAdditionalRnData = {
                sheet_policy_number: rnData?.policy_number,
                insurer_name: rnData?.insurer_name,
                insurer_id: rnData?.insurer_id,
                broker_name: rnData?.broker_name,
                broker_id: rnData?.broker_id,
                business_type: rnData?.business_type,
                registration_number: rnData?.registration_number,
                engine_number: rnData?.engine_number,
                chassis_number: rnData?.chassis_number,
                itms_flag: rnData?.itms_flag,
                file_type: rnData?.file_type,
                file_name: fileName,
                formatted_file_name: s3Response.formattedFileName,
                cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.NEW,
                status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                retry: 0,
                s3_url: s3Response.s3Url,
                rn_month: rnData?.rn_month,
                rn_year: rnData?.rn_year,
                doc_id: rnData?.doc_id,
                sheet_name: rnData?.sheet_name,
                sheet_id: rnData._id ? rnData._id.toString() : "",
            };
            return insertDocument;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNSUS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
