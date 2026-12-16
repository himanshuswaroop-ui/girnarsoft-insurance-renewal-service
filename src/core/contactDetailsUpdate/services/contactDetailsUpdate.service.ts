import { Inject, Injectable } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ContactDetailsUpdateParamDto, ContactDetailsUpdateProducerDto } from "../dto/contactDetailsUpdate.dto";
import path from "path";
import * as fs from "fs-extra";
import { IContactDetailsUpdateDoc, InputDto } from "../interfaces/contactDetailsUpdate.interface";
import documentServiceUpload from "src/lib/documentServiceUtility.lib";
import * as xlsx from "xlsx";
import { ContactDetailsUpdateRepository } from "../repositories/contactDetailsUpdate.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { ContactDetailsUpdateDocument } from "../schema/contactDetailsUpdate.schema";
import { ContactDetailsSheetRepository } from "../repositories/contactDetailsSheet.repository";

@Injectable()
export class ContactDetailsUpdateService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly rabbitMqClient: RabbitMqClient,
        private readonly contactDetailsUpdateRepository: ContactDetailsUpdateRepository,
        private readonly configRepository: ConfigRepository,
        private readonly contactDetailsSheetRepository: ContactDetailsSheetRepository,
    ) {}

    async uploadSheet(reqData: InputDto<ContactDetailsUpdateParamDto, Express.Multer.File>, user: any) {
        try {
            const response = await this.processAndSaveSheetData(reqData, user);
            return {
                status: true,
                email: user,
                message: "Process initiated",
            };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async processAndSaveSheetData(reqData: InputDto<ContactDetailsUpdateParamDto, Express.Multer.File>, user: any) {
        try {
            const file = reqData.file;
            if (!file) {
                throw ResponseFormatter.getFormattedError("CDUS002", MessageConstants.FILE_NOT_FOUND);
            }

            const fileExtension = path.extname(file.originalname);
            if (![".xlsx", ".xls", ".csv"].includes(fileExtension)) {
                throw ResponseFormatter.getFormattedError("CDUS003", MessageConstants.INCORRECT_FILE_FORMAT);
            }

            await this.processDocument(file, reqData, user);
            return { message: "Successfully uploaded in db" };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        } finally {
            await this.deleteFile(reqData.file);
        }
    }

    async deleteFile(file: Express.Multer.File) {
        try {
            await fs.promises.unlink(file.path);
        } catch (err) {
            console.warn("Failed to delete file:", file?.path, err.message);
        }
    }

    async processDocument(
        file: Express.Multer.File,
        reqData: InputDto<ContactDetailsUpdateParamDto, Express.Multer.File>,
        user: any,
    ) {
        try {
            const configName = Constants.DB_CONFIG_KEYS.CONTACT_DETAILS_UPDATE_MAPPING;
            const config = await this.getConfigFromDb(configName);
            const fileBuffer = await this.getFileBuffer(file.path);
            const sheetName = file.originalname;
            file.buffer = fileBuffer;
            const currDocId: string = await documentServiceUpload(file);
            const workbook = xlsx.read(fileBuffer, { type: "buffer" });
            const currentSheet = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[currentSheet];
            const sheetData = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
            await this.validateSheetData(sheetData, config, reqData.params);
            await this.contactDetailsSheetRepository.insertOne({
                sheet_name: sheetName,
                doc_id: currDocId,
                uploaded_by: user || "NA",
                total_records: sheetData.length - 1, // Exclude header row
                lob: reqData.params.lob,
            });
            const preparedData: IContactDetailsUpdateDoc[] = this.prepareSheetDataToSave(
                reqData,
                sheetData,
                config,
                currDocId,
                user,
                sheetName,
            );
            const chunkSize = Constants.CONTACT_DETAILS_UPDATE_CONSTANTS.CONTACT_DETAILS_SHEET_SAVING_LIMIT;
            for (let j = 0; j < preparedData.length; j += chunkSize) {
                try {
                    const chunk = preparedData.slice(j, j + chunkSize);
                    const response = await this.contactDetailsUpdateRepository.createMany(chunk);
                } catch (e) {
                    console.log(e);
                    continue;
                }
            }
            return true;
        } catch (err) {
            console.log("error caught while saving date in db: ", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CDUS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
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
                ResponseFormatter.getFormattedError("CDUS006", MessageConstants.NO_CONFIG_FOUND, JSON.stringify(err)),
            );
        }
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

    private async validateSheetData(sheetData: any, config: any, reqData: any) {
        try {
            const headers = sheetData[0] as string[];
            const mandatoryFields = Constants.CONTACT_DETAILS_UPDATE_CONSTANTS.MANDATORY_SHEET_COLUMNS;

            headers.forEach((header, index) => (headers[index] = header.trim()));

            const uploadSource = reqData.upload_source;
            const sourceConfig = config[uploadSource];
            const propertyMap = sourceConfig?.properties;

            if (ValidationUtility.isEmpty(propertyMap)) {
                throw ResponseFormatter.getFormattedError("CDUS007", MessageConstants.NO_CONFIG_FOUND);
            }

            const keyNotPresent = [];
            for (const headerName in propertyMap) {
                if (
                    Object.prototype.hasOwnProperty.call(propertyMap, headerName) &&
                    mandatoryFields.includes(propertyMap[headerName]) &&
                    !headers.includes(headerName)
                ) {
                    keyNotPresent.push(headerName);
                }
            }

            if (keyNotPresent.length > 0) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "CDUS008",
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
                ResponseFormatter.getFormattedError("CDUS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    prepareSheetDataToSave(
        reqData: InputDto<ContactDetailsUpdateParamDto, Express.Multer.File>,
        sheetData: any,
        config: any,
        docId: string,
        user: any,
        sheetName: string,
    ): IContactDetailsUpdateDoc[] {
        const prepareFinalData: IContactDetailsUpdateDoc[] = [];

        if (sheetData.length > 0) {
            const headers = sheetData[0] as string[];
            const rows = sheetData.slice(1);

            const uploadSource = reqData.params.upload_source;
            const sourceConfig = config[uploadSource];
            const propertyMap = sourceConfig?.properties;

            if (!propertyMap) {
                throw new Error(`No configuration found for upload source: ${uploadSource}`);
            }

            for (const row of rows) {
                const rowData: any = {};

                headers.forEach((header, index) => {
                    const trimmedHeader = header.trim();
                    const mappedKey = propertyMap[trimmedHeader];
                    if (mappedKey) {
                        rowData[mappedKey] = row[index] ? row[index] : "";
                    }
                });
                const prepareData: IContactDetailsUpdateDoc = {
                    itms_id: rowData?.itms_ticket_id,
                    updated_contact_number: rowData?.updated_mobile_number,
                    updated_email: rowData?.updated_email_address,
                    doc_id: docId,
                    status: Constants.CONTACT_UPDATE_STATUS.NEW,
                    upload_source: uploadSource,
                    uploaded_by: user || "NA",
                    retry: 0,
                    sheet_name: sheetName,
                    stage: Constants.CONTACT_DETAILS_UPDATE_STAGES.INITIAL.code,
                    lob: reqData.params.lob,
                };

                prepareFinalData.push(prepareData);
            }
        }
        return prepareFinalData;
    }

    async prepareAndPushDataToQueue(query: any) {
        try {
            const conditionObj = {
                status: query?.status,
            };

            const contactUpdateData: ContactDetailsUpdateDocument[] =
                await this.contactDetailsUpdateRepository.findWithOptions(
                    conditionObj,
                    Constants.CONTACT_DETAILS_UPDATE_CONSTANTS.PUSHED_TO_QUEUE_LIMIT,
                );
            for (const data of contactUpdateData) {
                try {
                    const contactDetailsUpdateObj: ContactDetailsUpdateProducerDto = {
                        _id: data._id,
                        itms_id: data.itms_id,
                        updated_contact_number: data.updated_contact_number,
                        updated_email: data.updated_email,
                        status: Number(data.status),
                        uploaded_by: data.uploaded_by || "N/A",
                        upload_source: data.upload_source || "N/A",
                        doc_id: data.doc_id,
                        retry: 0,
                        sheet_name: data.sheet_name,
                        lob: data.lob,
                    };

                    if (data.errorMsg) {
                        contactDetailsUpdateObj.errorMsg = data.errorMsg;
                    }

                    await this.pushToQueue(contactDetailsUpdateObj);
                } catch (itemError) {
                    console.log(itemError);
                }
            }
            return { message: "successfully pushed to queue", status: 200 };
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            Promise.reject(ResponseFormatter.getFormattedError("CDUS010", MessageConstants.INTERNAL_ERROR));
        }
    }

    async pushToQueue(dataObj: any) {
        try {
            this.rabbitMqClient.producer(
                Constants.QUEUE_CONFIG.contactDetailsUpdateExchange,
                Constants.QUEUE_CONFIG.contactDetailsUpdateRoutingKey,
                dataObj,
            );
            return Promise.resolve({ status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                Promise.reject(err);
            }
            Promise.reject(ResponseFormatter.getFormattedError("CDUS011", MessageConstants.INTERNAL_ERROR));
        }
    }
}
