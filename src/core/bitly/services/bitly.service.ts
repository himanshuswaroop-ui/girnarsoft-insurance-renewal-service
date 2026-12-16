import * as fs from "fs";
// import * as ExcelJS from 'exceljs';
import path from "path";
import axios from "axios";
import csvParser from "csv-parser";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { BitlyDataDto, BitlyProcessQuery } from "../dto/bitly.dto";
import { IBitlyData } from "../interfaces/bitly.interface";
import { PassThrough } from "stream";
import { BitlyRepository } from "../repositories/bitly.repository";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { BITLY_INSURER_API_DOC_ID, BitlyFailedReason, BitlyStatusCode } from "../schema/bitly.schema";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import { IPmsMotorPolicyListResponse } from "src/core/common/interfaces/IItmsPmsAPI.interface";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { IAuthenticatedUser } from "src/core/users/interfaces/IUsers";
import { BitlySheetRepository } from "../repositories/bitly-sheets.repository";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { BitlySheetsDocument } from "../schema/bitly-sheets.schema";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";

@Injectable()
export class BitlyService {
    constructor(
        private readonly bitlyRepository: BitlyRepository,
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLogService: ThirdPartyApiLogService,
        private readonly itmsPmsApiService: ItmsPmsAPIService,
        private readonly bitlySheetRepository: BitlySheetRepository,
        private readonly documentService: DocumentAPIService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly motorLeadRepository: MotorLeadRepository,
    ) {}

    private readonly requiredColumns = [
        `${Constants.BITLY_CONFIG.EXCEL_HEADERS.POLICY_NUMBER}`,
        `${Constants.BITLY_CONFIG.EXCEL_HEADERS.ITMS_TICKET_ID}`,
        `${Constants.BITLY_CONFIG.EXCEL_HEADERS.LOB}`,
        `${Constants.BITLY_CONFIG.EXCEL_HEADERS.BITLY_LINK}`,
    ];

    async uploadBitlyDataFile(file: Express.Multer.File, user: IAuthenticatedUser) {
        try {
            if (!file) {
                throw ResponseFormatter.getFormattedError("BS001", MessageConstants.FILE_NOT_FOUND);
            }

            // check supported file extension
            const fileExtension = path.extname(file.originalname);
            // if (fileExtension !== '.xlsx' && fileExtension !== '.xls') {
            if (fileExtension !== ".csv") {
                throw ResponseFormatter.getFormattedError("BS002", MessageConstants.INCORRECT_FILE_FORMAT);
            }

            // validate file headers and get totalCount
            const validationResp: any = await this.validateUploadedFile(file.path);
            if (Number(validationResp.totalRecords) > 30000) {
                throw ResponseFormatter.getFormattedError("BS002", "Please upload file with less than 30000 records.");
            }
            // upload to doc service
            const docUploadObj = {
                filePath: file.path,
                fileName: file.filename,
                fileExt: fileExtension,
            };
            const documentId = await this.documentService.docServiceUpload(Constants.MODULE_NAMES.BITLY, docUploadObj);

            const bitlyObj = {
                doc_id: documentId,
                uploadedBy: user.user,
                status: Constants.BITLY_CONFIG.BITLY_SHEET_STATUS.UNPICKED,
                total_records: validationResp.totalRecords,
                success_records: 0, // Default to 0
            };

            const createdDoc = await this.bitlySheetRepository.createDoc(bitlyObj);
            return Promise.resolve({ message: "Data Saved", status: 200, createdDoc });
        } catch (err) {
            this.logger.error("uploadBitlyDataFile ~ e:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private validateUploadedFile(filePath: string) {
        try {
            return new Promise((resolve, reject) => {
                let totalRecords = 0;
                const stream = fs
                    .createReadStream(filePath)
                    .pipe(csvParser())
                    .on("headers", (headers) => {
                        // Normalize headers to remove BOM and whitespace
                        const normalizedHeaders = headers.map((header) => header.trim().replace(/^\ufeff/, ""));
                        // Validate columns
                        const missingColumns = this.requiredColumns.filter((col) => !normalizedHeaders.includes(col));

                        if (missingColumns.length) {
                            stream.destroy();
                            reject(new BadRequestException(`Missing required columns: ${missingColumns.join(", ")}`));
                        }
                    })
                    .on("data", (data) => {
                        totalRecords++;
                    })
                    .on("end", () => {
                        resolve({
                            totalRecords,
                        });
                    })
                    .on("error", (err) => reject(err));
            });
        } catch (err) {
            this.logger.error("validateUploadedFile ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async parseBitlySheet() {
        let id;
        const updateObj = { status: Constants.BITLY_CONFIG.BITLY_SHEET_STATUS.FAILED, success_records: 0 };
        try {
            const docRes: BitlySheetsDocument = await this.bitlySheetRepository.findOneDoc({
                status: Constants.BITLY_CONFIG.BITLY_SHEET_STATUS.UNPICKED,
            });
            this.logger.debug("parseBitlySheet ~ docRes:", { docRes });
            if (ValidationUtility.isEmpty(docRes)) {
                return Promise.resolve({ status: 200, message: "No data to process" });
            }
            id = docRes._id;
            this.logger.debug("parseBitlySheet ~ id:", { id });
            await this.bitlySheetRepository.findByIdAndUpdate(
                { _id: id },
                { status: Constants.BITLY_CONFIG.BITLY_SHEET_STATUS.IN_PROGRESS },
            );
            const documentAccessToken = await this.documentService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.BITLY,
                docRes.doc_id,
                String(docRes._id),
            );
            const attachmentUrl =
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                documentAccessToken;
            // const processResp = await this.processAndInsertDocInBitly(attachmentUrl, docRes); //!changing this method with download and process
            console.log(" document access toke ", documentAccessToken);
            const docDownloadResp = await this.documentService.getDocumentFromDocumentService(
                Constants.MODULE_NAMES.BITLY,
                documentAccessToken[0],
                String(docRes._id),
            );
            console.log("parseBitlySheet ~ docDownloadResp:", docDownloadResp);
            const processResp = await this.processAndInsertDocInBitlyFile(docDownloadResp.file, docRes);
            this.logger.error("parseBitlySheet ~ processResp:", processResp);
            fs.unlink(docDownloadResp.file, (err) => {
                if (err) throw err;
                console.log(`${docDownloadResp.file} was deleted`);
            });
            updateObj.status = Constants.BITLY_CONFIG.BITLY_SHEET_STATUS.COMPLETED;
            updateObj.success_records = processResp.successCount;
            return Promise.resolve({ message: "Data process and insertion done", status: 200 });
        } catch (err) {
            this.logger.error("parseBitlySheet ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        } finally {
            console.log(" going to run finally block");
            if (id) await this.bitlySheetRepository.findByIdAndUpdate({ _id: id }, updateObj);
        }
    }

    async processAndInsertDocInBitlyFile(
        filePath: string,
        docRes: BitlySheetsDocument,
    ): Promise<{ successCount: number }> {
        return new Promise((resolve, reject) => {
            const batch: any[] = [];
            let successCount = 0;

            const stream = fs
                .createReadStream(filePath)
                .pipe(csvParser())
                .on("data", async (row) => {
                    batch.push(this.prepDataToInsert(row, docRes.doc_id));
                    if (batch.length === 5000) {
                        stream.pause(); // Pause stream during DB operation
                        try {
                            await this.bitlyRepository.created(batch);
                            successCount += batch.length;
                            console.log(" batch inserted ");
                            batch.length = 0; // Clear batch
                        } catch (error) {
                            console.log("error occurred in data process ", error);
                            stream.destroy();
                            reject(new BadRequestException(`Failed to insert batch: ${error.message}`));
                        }
                        stream.resume(); // Resume stream
                    }
                })
                .on("end", async () => {
                    if (batch.length > 0) {
                        try {
                            await this.bitlyRepository.created(batch);
                            successCount += batch.length;
                            console.log(" final batch inserted ");
                        } catch (error) {
                            console.log("error occurred in end process ", error);
                            reject(new BadRequestException(`Failed to insert last batch: ${error.message}`));
                        }
                    }
                    resolve({ successCount });
                })
                .on("error", (err) => {
                    console.log("error occurred in main process ", err);
                    reject(new BadRequestException(`Failed to process file: ${err.message}`));
                });
        });
    }

    async processAndInsertDocInBitly(fileUrl: string, docRes: BitlySheetsDocument): Promise<{ successCount: number }> {
        return new Promise((resolve, reject) => {
            const batch: any[] = [];
            let successCount = 0;
            axios
                .get(fileUrl, { responseType: "stream" })
                .then((response) => {
                    const stream = response.data
                        .pipe(csvParser())
                        .on("data", async (row) => {
                            batch.push(this.prepDataToInsert(row, docRes.doc_id));
                            if (batch.length === 5000) {
                                stream.pause(); // Pause stream during DB operation
                                try {
                                    await this.bitlyRepository.created(batch);
                                    successCount += batch.length;
                                    console.log(" batch inserted ");
                                    batch.length = 0; // Clear batch
                                } catch (error) {
                                    console.log("error occurred in data process ", error);
                                    stream.destroy();
                                    reject(new BadRequestException(`Failed to insert batch: ${error.message}`));
                                }
                                stream.resume(); // Resume stream
                            }
                        })
                        .on("end", async () => {
                            if (batch.length > 0) {
                                try {
                                    await this.bitlyRepository.created(batch);
                                    successCount += batch.length;
                                    console.log(" final batch inserted ");
                                } catch (error) {
                                    console.log("error occurred in end process ", error);
                                    reject(new BadRequestException(`Failed to insert last batch: ${error.message}`));
                                }
                            }
                            resolve({ successCount });
                        })
                        .on("error", (err) => {
                            console.log("error occurred in main process ", err);
                            reject(new BadRequestException(`Failed to process file: ${err.message}`));
                        });
                })
                .catch((err) => {
                    console.log("error occurred in api process ", err);
                    reject(new BadRequestException(`Failed to fetch file from URL: ${err.message}`));
                });
        });
    }

    private prepDataToInsert(row: any, curr_doc_id: string) {
        const sanitizedRow: any = {};
        Object.keys(row).forEach((key) => {
            const sanitizedKey = key.trim().replace(/\ufeff/g, ""); // Remove BOM and trim
            sanitizedRow[sanitizedKey] = row[key];
        });

        const tempData: any = {
            itms_ticket_id: sanitizedRow.itmsTicketId || null,
            policy_number: sanitizedRow.policyNumber ? this.removeDoubleQuotes(sanitizedRow.policyNumber) : "",
            bitly_url: sanitizedRow.bitlyLink,
            lob: sanitizedRow.lob ? sanitizedRow.lob.toLowerCase() : "",
            status: Constants.BITLY_CONFIG.BITLY_STATUS_CODE.UNPICKED,
            retry: 0,
            doc_id: curr_doc_id,
        };

        if ((!tempData.itms_ticket_id && !tempData.policy_number) || !tempData.bitly_url) {
            tempData.status = Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED;
            tempData.failed_reason = Constants.BITLY_CONFIG.BITLY_FAILED_REASON.POLICY_NUMBER_TICKET_ID_MISSING;
        }
        return tempData;
    }

    private logHeap(label: string): void {
        try {
            const mem = process.memoryUsage();
            this.logger.info(`HEAP_MONITOR [${label}]`, {
                heapUsed: `${Math.round(mem.heapUsed / 1024 / 1024)}MB`,
                heapTotal: `${Math.round(mem.heapTotal / 1024 / 1024)}MB`,
                rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
            });
        } catch (e) {
            // diagnostic logging must never disrupt the calling flow
        }
    }

    async processBitlyUrl(query: BitlyProcessQuery) {
        try {
            this.logHeap("bitly:processBitlyUrl:start");
            const data = await this.fetchData(query);
            await this.updateStatus(data);

            for (const ent of data) {
                try {
                    // insurer RN queue links: retry the LMW push only, never touch ITMS
                    if (ent.doc_id === BITLY_INSURER_API_DOC_ID) {
                        await this.pushInsurerBitlyToLmw(ent);
                        continue;
                    }

                    const itmsResponse = await this.checkITMSStatus(ent, Constants.PRODUCT_TYPE.MOTOR);
                    if (!itmsResponse) {
                        continue;
                    }

                    let ticket_id = ent.itms_ticket_id;
                    if (ticket_id == null) {
                        ticket_id = itmsResponse[0].requestId;
                        await this.bitlyRepository.update(ent._id, { itms_ticket_id: ticket_id });
                    }

                    await this.processing(ent, ticket_id);
                } catch (error) {
                    const updates = {
                        $set: { status: BitlyStatusCode.FAILED, failed_reason: BitlyFailedReason.UNEXPECTED_ERROR },
                    };
                    await this.bitlyRepository.update(ent._id, updates);
                    await this.updateRenewalLead(ent, BitlyStatusCode.FAILED, BitlyFailedReason.UNEXPECTED_ERROR);
                }
            }
            this.logHeap("bitly:processBitlyUrl:end");
            return Promise.resolve({ message: "Success", status: 200 });
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async fetchData(query: BitlyProcessQuery) {
        try {
            const options: any = {};
            const condition = {
                $and: [
                    {
                        retry: { $lt: Constants.BITLY_CONFIG.BITLY_MAX_RETRY_COUNT },
                        lob: Constants.PRODUCT_TYPE_MAPPING.motor,
                    },
                    {
                        $or: [{ status: BitlyStatusCode.UNPICKED }, { status: BitlyStatusCode.FAILED }],
                    },
                ],
            };
            const limit = query?.limit ? query.limit : Constants.BITLY_CONFIG.BITLY_LIMIT_RATE;
            options.limit = limit;
            const data = await this.bitlyRepository.find(condition, {}, options);

            return data;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async updateStatus(data: IBitlyData[]) {
        try {
            const ids = data.map((item: IBitlyData) => item._id);
            const updates = {
                status: BitlyStatusCode.IN_PROCESS,
                $inc: { retry: 1 },
            };
            const result = await this.bitlyRepository.updateMany(ids, updates);
            return result;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async checkITMSStatus(item: IBitlyData, productType: number) {
        try {
            let filters: { policyNo?: string; requestedId?: number };
            if (ValidationUtility.isEmpty(item.itms_ticket_id)) {
                filters = { policyNo: item.policy_number };
            } else {
                filters = { requestedId: item.itms_ticket_id };
            }

            // SAFETY: without a ticket id or policy number, the ITMS call would be an unbounded
            // getAll request that returns the entire dataset and OOMs the pod. Skip such records.
            if (!filters.requestedId && !filters.policyNo) {
                const updates = {
                    $set: {
                        status: BitlyStatusCode.FAILED,
                        failed_reason: BitlyFailedReason.POLICY_NUMBER_TICKET_ID_MISSING,
                    },
                };
                await this.bitlyRepository.update(item._id, updates);
                await this.updateRenewalLead(
                    item,
                    BitlyStatusCode.FAILED,
                    BitlyFailedReason.POLICY_NUMBER_TICKET_ID_MISSING,
                );
                return false;
            }

            const itmsResponse: IPmsMotorPolicyListResponse[] = await this.itmsPmsApiService.getMotorPolicylist(
                Constants.MODULE_NAMES.BITLY,
                filters,
            );
            if (itmsResponse.length === 0) {
                const updates = {
                    $set: {
                        status: BitlyStatusCode.FAILED,
                        itms_response_get_details: MessageConstants.ITMS_NOT_FOUND_RESPONSE,
                        failed_reason: BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS,
                    },
                };
                await this.bitlyRepository.update(item._id, updates);
                await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS);
                return false;
            }
            const source = itmsResponse[0]?.policySource ?? "";
            const sub_source = itmsResponse[0]?.policySubSource ?? "";
            const dealer_gcd_id = itmsResponse[0]?.dealerGcdId ?? "";
            const partnerNameFromTickets = `${itmsResponse[0]?.dealerFirstName ?? ""} ${
                itmsResponse[0]?.dealerLastName ?? ""
            }`.trim();
            const partner_name = partnerNameFromTickets ?? "";
            const itmsgetupdates = {
                $set: {
                    itms_response_get_details: MessageConstants.ITMS_GET_POLICY_SUCCESS_RESPONSE,
                    source,
                    sub_source,
                    dealer_gcd_id,
                    partner_name,
                },
            };
            await this.bitlyRepository.update(item._id, itmsgetupdates);
            return Promise.resolve(itmsResponse);
        } catch (err) {
            const updates = {
                $set: { status: BitlyStatusCode.FAILED, failed_reason: BitlyFailedReason.UNEXPECTED_ERROR },
            };
            await this.bitlyRepository.update(item._id, updates);
            return Promise.resolve(false);
        }
    }

    async processing(item: IBitlyData, ticket_id: number) {
        try {
            const res_itms = await this.updateBitlyonITMS(item, ticket_id);
            const res_lmw = await this.updateBitlyonLMW(item, ticket_id);

            if (res_itms && res_lmw) {
                const updates = { $set: { status: BitlyStatusCode.SUCCESS } };
                await this.bitlyRepository.update(item._id, updates);
                await this.updateRenewalLead(item, BitlyStatusCode.SUCCESS);
            }
        } catch (error) {
            const updates = {
                $set: { status: BitlyStatusCode.FAILED, failed_reason: BitlyFailedReason.UNEXPECTED_ERROR },
            };
            await this.bitlyRepository.update(item._id, updates);
        }
    }

    async updateBitlyonITMS(item: IBitlyData, ticket_id: number) {
        try {
            const body = {
                bitly_url: item.bitly_url,
                ticket_id: `${ticket_id}`,
            };

            const params: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.UPDATE_BITLY.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.UPDATE_BITLY.URL,
                headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                body,
                leadId: null,
            };

            const res_itms = await this.thirdPartyUtility.put(params);

            if (res_itms.status === "F") {
                const updatesItms = {
                    $set: { status: BitlyStatusCode.FAILED, failed_reason: BitlyFailedReason.ADD_BITLY_FAILED_ON_ITMS },
                };
                await this.bitlyRepository.update(item._id, updatesItms);
                await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.ADD_BITLY_FAILED_ON_ITMS);
                return false;
            }

            const updates = { $set: { itms_response_add_bitly: MessageConstants.ITMS_UPDATE_SUCESS_RESPONSE } };
            await this.bitlyRepository.update(item._id, updates);
            return res_itms;
        } catch (error) {
            const updates = {
                $set: {
                    status: BitlyStatusCode.FAILED,
                    itms_response_add_bitly: MessageConstants.UNEXPECTED_ERROR,
                    failed_reason: BitlyFailedReason.UNEXPECTED_ERROR,
                },
            };
            await this.bitlyRepository.update(item._id, updates);
            await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.UNEXPECTED_ERROR);
            return false;
        }
    }

    async updateBitlyonLMW(item: IBitlyData, ticket_id: number) {
        try {
            const body = {
                prev_request_id: String(ticket_id),
                bitly_url: item.bitly_url,
            };

            const params = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.UPDATE_BITLY.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.UPDATE_BITLY.URL,
                body,
                leadId: null,
            };

            const res_lmw = await this.thirdPartyUtility.put(params);

            // LMW answers 200 "Success" even when the lead is missing: `data` is then [] or absent
            if (ValidationUtility.isEmpty(res_lmw?.data)) {
                const updatesLmw = { $set: { lmw_response_add_bitly: MessageConstants.LMW_NOT_FOUND_RESPONSE } };
                await this.bitlyRepository.update(item._id, updatesLmw);
                await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.LEAD_NOT_FOUND_ON_LMW);
                return true;
            }
            const updates = { $set: { lmw_response_add_bitly: res_lmw.message } };
            await this.bitlyRepository.update(item._id, updates);
            return res_lmw;
        } catch (error) {
            const updates = {
                $set: {
                    status: BitlyStatusCode.FAILED,
                    lmw_response_add_bitly: MessageConstants.UNEXPECTED_ERROR,
                    failed_reason: BitlyFailedReason.UNEXPECTED_ERROR,
                },
            };
            await this.bitlyRepository.update(item._id, updates);
            await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.UNEXPECTED_ERROR);
            return false;
        }
    }

    /**
     * Records a bitly link received from the insurer renewal notice queue.
     * It stays IN_PROCESS (so the bitly cron ignores it) until the ITMS ticket is known.
     */
    async createInsurerBitlyRecord(bitlyUrl: string, policyNumber: string) {
        const bitlyDoc: IBitlyData = {
            bitly_url: bitlyUrl,
            policy_number: policyNumber || "",
            lob: Constants.PRODUCT_TYPE_MAPPING.motor,
            status: BitlyStatusCode.IN_PROCESS,
            retry: 0,
            doc_id: BITLY_INSURER_API_DOC_ID,
        };
        return this.bitlyRepository.insertOneRecord(bitlyDoc);
    }

    /**
     * Called once the renewal notice flow has found the ITMS ticket.
     * prevRequestId is the ITMS requestId (renewal notice policy_id / motor_leads.itms_ticket_id).
     */
    async pushInsurerBitlyToLmwById(bitlyId: string, prevRequestId: string) {
        const ticketId = Number(prevRequestId);
        const ticketUpdate = Number.isFinite(ticketId) && ticketId > 0 ? { itms_ticket_id: ticketId } : {};
        const item: IBitlyData = await this.bitlyRepository.update(bitlyId, {
            $set: { ...ticketUpdate, status: BitlyStatusCode.IN_PROCESS, retry: 0 },
            $unset: { failed_reason: "" },
        });
        return this.pushInsurerBitlyToLmw(item);
    }

    /**
     * Pushes an insurer bitly link to LMW only (no ITMS call).
     * On failure the record is marked FAILED and retried by processBitlyUrl until BITLY_MAX_RETRY_COUNT.
     */
    async pushInsurerBitlyToLmw(item: IBitlyData) {
        try {
            if (!item.itms_ticket_id) {
                await this.markInsurerBitlyFailed(item, BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS);
                return false;
            }

            const params = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.UPDATE_BITLY.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.UPDATE_BITLY.URL,
                body: {
                    prev_request_id: String(item.itms_ticket_id),
                    bitly_url: item.bitly_url,
                },
                leadId: null,
            };
            const res_lmw = await this.thirdPartyUtility.put(params);

            // LMW answers 200 "Success" for both outcomes: a found lead returns `data` (the lead object),
            // a missing lead returns no `data` at all (seen on stage), so a missing/empty `data` means not found
            if (!res_lmw || ValidationUtility.isEmpty(res_lmw.data)) {
                await this.markInsurerBitlyFailed(item, BitlyFailedReason.LEAD_NOT_FOUND_ON_LMW, {
                    lmw_response_add_bitly: MessageConstants.LMW_NOT_FOUND_RESPONSE,
                });
                return false;
            }

            await this.bitlyRepository.update(item._id, {
                $set: { status: BitlyStatusCode.SUCCESS, lmw_response_add_bitly: res_lmw.message },
                $unset: { failed_reason: "" },
            });
            // sets motor_leads.bitly_url (overwriting any existing link) and bitly_status.insurer_api
            await this.updateRenewalLead(item, BitlyStatusCode.SUCCESS);
            return true;
        } catch (err) {
            this.logger.error("BitlyService ~ pushInsurerBitlyToLmw ~ err:", err);
            await this.markInsurerBitlyFailed(item, BitlyFailedReason.UNEXPECTED_ERROR, {
                lmw_response_add_bitly: MessageConstants.UNEXPECTED_ERROR,
            });
            return false;
        }
    }

    /**
     * The renewal notice flow gave up finding the ITMS ticket. Marks the link as finally failed;
     * retry is set to the max so the bitly cron never picks it up.
     */
    async markInsurerBitlyTicketNotFound(bitlyId: string) {
        const item: IBitlyData = await this.bitlyRepository.update(bitlyId, {
            $set: {
                status: BitlyStatusCode.FAILED,
                failed_reason: BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS,
                retry: Constants.BITLY_CONFIG.BITLY_MAX_RETRY_COUNT,
            },
        });
        await this.updateRenewalLead(item, BitlyStatusCode.FAILED, BitlyFailedReason.LEAD_NOT_FOUND_ON_ITMS);
        return true;
    }

    private async markInsurerBitlyFailed(item: IBitlyData, reason: BitlyFailedReason, extra: any = {}) {
        try {
            await this.bitlyRepository.update(item._id, {
                $set: { status: BitlyStatusCode.FAILED, failed_reason: reason, ...extra },
            });
            await this.updateRenewalLead(item, BitlyStatusCode.FAILED, reason);
        } catch (err) {
            this.logger.error("BitlyService ~ markInsurerBitlyFailed ~ err:", err);
        }
    }

    async getBitlyDashBoardCount(query: BitlyDataDto, statusCode?: number) {
        try {
            const findCondition: {
                [key: string]: any;
            } = {};
            if (query.startDate && query.endDate) {
                findCondition.createdAt = {
                    $gte: new Date(query.startDate),
                    $lt: new Date(query.endDate),
                };
            } else if (!query.startDate && !query.endDate) {
                const last7days = new Date();
                last7days.setDate(last7days.getDate() - 7);
                findCondition.createdAt = {
                    $gte: last7days,
                };
            }
            if (query.lob) {
                findCondition.lob = query.lob;
            }
            if (statusCode !== undefined) {
                findCondition.status = statusCode;
            }

            const countResponse = await this.bitlyRepository.countDocuments(findCondition);
            return countResponse;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getBitlyDashData(query: BitlyDataDto) {
        try {
            const options: any = {};
            const sortOptions = { _id: -1 };
            const limit = 20;
            const page_no = query.page_no || 1;
            const skipValue = (page_no - 1) * limit;
            if (!query.is_data_for_export) {
                options.limit = limit;
                options.skipValue = skipValue;
            }

            options.sortOptions = sortOptions;

            const projections = {
                _id: 1,
                itms_ticket_id: 1,
                policy_number: 1,
                bitly_url: 1,
                lob: 1,
                status: 1,
                retry: 1,
                failed_reason: 1,
                source: 1,
                sub_source: 1,
                partner_name: 1,
                dealer_gcd_id: 1,
                createdAt: 1,
                updatedAt: 1,
            };

            const findCondition: {
                [key: string]: any;
            } = {};
            if (query.ticket_id) findCondition.itms_ticket_id = query.ticket_id;
            if (query.policy_number) findCondition.policy_number = query.policy_number;
            if (query.lob) findCondition.lob = query.lob;
            if (query.status)
                findCondition.status = Constants.BITLY_CONFIG.BITLY_STATUS_CODE[query.status.toUpperCase()];
            if (query.startDate && query.endDate) {
                findCondition.createdAt = {
                    $gte: new Date(query.startDate),
                    $lt: new Date(query.endDate),
                };
            } else if (query.startDate) {
                findCondition.createdAt = { $gt: new Date(query.startDate) };
            } else if (query.endDate) {
                findCondition.createdAt = { $lt: new Date(query.endDate) };
            }

            const successResponse = await this.bitlyRepository.find(findCondition, projections, options);

            const [TotalReceived, SucessCount, FailedCount, InProcessCount, UnpickedCount] = await Promise.all([
                this.getBitlyDashBoardCount(query),
                this.getBitlyDashBoardCount(query, Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS),
                this.getBitlyDashBoardCount(query, Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED),
                this.getBitlyDashBoardCount(query, Constants.BITLY_CONFIG.BITLY_STATUS_CODE.IN_PROCESS),
                this.getBitlyDashBoardCount(query, Constants.BITLY_CONFIG.BITLY_STATUS_CODE.UNPICKED),
            ]);

            const countData = {
                totalReceived: TotalReceived ? TotalReceived : 0,
                sucessCount: SucessCount ? SucessCount : 0,
                failedCount: FailedCount ? FailedCount : 0,
                inProcessCount: InProcessCount ? InProcessCount : 0,
                unpickedCount: UnpickedCount ? UnpickedCount : 0,
            };

            const updatedSuccessResponse = successResponse.map((successLead) => {
                const newLead = { ...successLead }._doc;
                newLead.status = Object.entries(Constants.BITLY_CONFIG.BITLY_STATUS_CODE).find(
                    ([key, val]) => val === newLead.status,
                )[0];
                if (newLead.failed_reason) {
                    newLead.failed_reason = Object.entries(Constants.BITLY_CONFIG.BITLY_FAILED_REASON).find(
                        ([key, val]) => val === newLead.failed_reason,
                    )[0];
                } else {
                    newLead.failed_reason = "N.A.";
                }
                return newLead;
            });

            const resData = {
                data: updatedSuccessResponse,
                count: countData,
            };
            return resData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private removeDoubleQuotes(policyNumber: string) {
        policyNumber = String(policyNumber);
        return policyNumber?.replace(/['"“”‘’]/g, "");
    }

    public async updateRenewalLead(item: IBitlyData, status: number, failedResponse?: number) {
        try {
            if (failedResponse && item.retry < Constants.BITLY_CONFIG.BITLY_MAX_RETRY_COUNT - 1) {
                return;
            }
            const policyNumber = item?.policy_number;
            const itmsTicketId = item?.itms_ticket_id;

            const findCondition: any = {};

            if (itmsTicketId) {
                findCondition.itms_ticket_id = itmsTicketId;
            } else if (policyNumber) {
                findCondition["prev_policy_number"] = policyNumber;
            } else {
                return true;
            }
            const sortOptions = {
                _id: -1,
            };

            const renewalLead = await this.motorLeadRepository.find(findCondition, {}, sortOptions, undefined, 1);

            if (renewalLead?.length != 0) {
                let bitlyType = "uploaded";
                if (item.doc_id === "auto_generated") {
                    bitlyType = "auto_generated";
                } else if (item.doc_id === BITLY_INSURER_API_DOC_ID) {
                    bitlyType = BITLY_INSURER_API_DOC_ID;
                }
                let failedReason = "";

                if (failedResponse) {
                    failedReason = Object.keys(Constants.BITLY_CONFIG.BITLY_FAILED_REASON).find(
                        (key) => Constants.BITLY_CONFIG.BITLY_FAILED_REASON[key] === failedResponse,
                    );
                }
                let unsetObj = {};
                const setObject: any = {
                    ...(status === Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS && { bitly_url: item.bitly_url }),
                    [`bitly_status.${bitlyType}.status`]: status,
                };

                if (failedReason) {
                    setObject[`bitly_status.${bitlyType}.failure_reason`] = failedReason;
                } else {
                    unsetObj = {
                        [`bitly_status.${bitlyType}.failure_reason`]: 1,
                    };
                }

                await this.motorLeadRepository.updateById(renewalLead[0]._id, setObject, unsetObj);
            }

            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
