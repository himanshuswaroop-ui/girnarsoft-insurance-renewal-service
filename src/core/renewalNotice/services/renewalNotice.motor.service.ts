import { Inject, Injectable } from "@nestjs/common";
import {
    IAdditionalRnData,
    IRenewalNoticeDuplicacyCheck,
    IRnFindCondition,
    ISplitRnData,
} from "../interfaces/renewalNoticeModule.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { RenewalNoticeRepository } from "../repositories/renewalNoticeModule.repository";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { Constants } from "src/config/constants/constants";
import FormData from "form-data";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { map } from "lodash";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import moment from "moment";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import * as querystring from "querystring";
import { RenewalNoticeDocument } from "../schema/renewalNoticeModule.schema";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import { IPmsMotorPolicyListResponse } from "src/core/common/interfaces/IItmsPmsAPI.interface";
import { RenewalNoticeCommunicationService } from "src/core/communication/service/renewal-notice-communication.service";
import { DateUtility } from "src/lib/dateUtility.lib";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { BitlyService } from "src/core/bitly/services/bitly.service";

@Injectable()
export class MotorRenewalNoticeService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
        private readonly s3UtilityService: S3UtilityService,
        private readonly thirdPartyAPILogService: ThirdPartyApiLogService,
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly configRepository: ConfigRepository,
        private readonly itmsPmsApiService: ItmsPmsAPIService,
        private readonly renewalNoticeCommProducer: RenewalNoticeCommunicationService,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly bitlyService: BitlyService,
    ) {}

    /**
     * Insurer bitly link handling once setTicketId has finished with a renewal notice record:
     * - ticket found (policyId given): push the link to LMW
     * - ticket not found and no retries left: mark the link as failed
     * Bitly failures never affect the renewal notice flow.
     */
    private async handleInsurerBitlyAfterTicketSearch(data: IAdditionalRnData, policyId?: string) {
        if (!data?.bitly_record_id) {
            return;
        }
        try {
            if (policyId) {
                await this.bitlyService.pushInsurerBitlyToLmwById(data.bitly_record_id, policyId);
            } else if (data.retry + 1 > Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_RETRY_MAX_COUNT) {
                // getLeadsToProcess only picks retry <= max, so this record will not be searched again
                await this.bitlyService.markInsurerBitlyTicketNotFound(data.bitly_record_id);
            }
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ handleInsurerBitlyAfterTicketSearch ~ err:", err);
        }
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

    async setPolicyNumber(limit: number) {
        try {
            this.logHeap("renewalNotice:setPolicyNumber:start");
            const leadsToProcess: IAdditionalRnData[] = await this.getLeadsToProcess(
                Constants.RENEWAL_NOTICE_CRON_CODES.NEW,
                limit,
            );
            if (leadsToProcess.length <= 0) {
                return true;
            }
            const updateIds = map(leadsToProcess, "_id");
            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS },
            );
            for (const data of leadsToProcess) {
                try {
                    const pageSize: any = await this.getSplitSizeForInsurer(data);
                    let dbUpdateValue: any;

                    if (!pageSize || data.file_type === Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.EXCEL) {
                        const resp = await this.setDataFromParser(data);
                        if (resp?.message === "failure") {
                            continue;
                        }
                    } else if (pageSize === -1) {
                        dbUpdateValue = {
                            retry: Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_RETRY_MAX_COUNT + 1,
                            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                            error_msg: MessageConstants.RENEWAL_NOTICE_ERROR.RN_15,
                            error_code: "RN_15",
                        };
                        await this.renewalNoticeRepository.update(data._id, dbUpdateValue);
                    } else if (pageSize === Constants.RENEWAL_NOTICE_CONSTANTS.PARSER_SPLITTER) {
                        await this.sendRnForSplitInParser(data);
                    } else {
                        await this.raiseSplitRequest(data, pageSize);
                    }
                } catch (err) {
                    this.logger.error("Renewal Notice setPolicyNumber", err);
                    const updateValue: any = {
                        status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                        retry: data.retry + 1,
                    };
                    let catchErrCode = "RN_11";
                    try {
                        const e: any = err;
                        const detail = typeof e?.detail === "string" ? JSON.parse(e.detail) : e?.detail;
                        const errors = detail?.response?.errors;
                        if (errors === "Insurer not found") {
                            catchErrCode = "RN_25";
                        } else if (errors === "Details not found") {
                            catchErrCode = "RN_23";
                        }
                    } catch (_) {}
                    updateValue.error_code = catchErrCode;
                    updateValue.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR[catchErrCode];
                    await this.renewalNoticeRepository.update(data._id, updateValue);
                }
            }
            this.logHeap("renewalNotice:setPolicyNumber:end");
            return true;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ setPolicyNumber ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async setDataFromParser(data: IAdditionalRnData) {
        try {
            const fileName = data?.file_name?.replace(/\.pdf$/i, "");
            const searchValue =
                data?.file_type === Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.EXCEL
                    ? data?.sheet_policy_number
                    : fileName;
            const searchItmsCondition =
                data?.itms_flag === Constants.RENEWAL_NOTICE_ITMS_FLAG.YES
                    ? { ticketId: searchValue }
                    : { policyNumber: searchValue };
            const itmsTicketDetailsData = await this.searchTicketOnItms(data, searchItmsCondition);
            const leadDataToSave: any = await this.getEligibleItmsTicketData(itmsTicketDetailsData);

            if (leadDataToSave.itms_ticket_id) {
                leadDataToSave.cron_code = Constants.RENEWAL_NOTICE_CRON_CODES.SET_TICKET_ID;
                leadDataToSave.retry = 0;
                leadDataToSave.status = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS;
                await this.renewalNoticeRepository.update(data?._id, leadDataToSave);
            } else {
                if (
                    data?.file_type === Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.PDF &&
                    !leadDataToSave &&
                    searchValue.startsWith("300")
                ) {
                    const policyNumber = this.formatandHandleIciciPolicyNumberByFilName(searchValue);
                    const itmsTicketSearchedData = await this.searchTicketOnItms(data, { policyNumber });
                    const leadData: any = await this.getEligibleItmsTicketData(itmsTicketSearchedData);
                    if (leadData.itms_ticket_id) {
                        leadData.cron_code = Constants.RENEWAL_NOTICE_CRON_CODES.SET_TICKET_ID;
                        leadData.retry = 0;
                        leadData.status = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS;
                        await this.renewalNoticeRepository.update(data?._id, leadData);
                    }
                    return;
                }

                const signedUrlObj = await this.getSignedUrlInputObject(data.s3_url);
                const s3Url = await this.s3UtilityService.getSignedUrl(signedUrlObj);
                const parsedData: any = await this.getParserData(s3Url, data);
                let updateObject: any;

                // =======true === stop
                // =======false == go with the current flow

                if (parsedData && parsedData.data) {
                    updateObject = this.getParserSuccessDbUpdateObject(
                        Constants.RENEWAL_NOTICE_CRON_CODES.MOTOR_SEARCH_ITMS,
                        parsedData,
                    );
                } else {
                    let errCode = "RN_23";
                    if (parsedData?.errors) {
                        if (
                            parsedData.errors === MessageConstants.RENEWAL_NOTICE_MESSAGE.SCANNED_PDF_FILE_NOT_SUPPORTED
                        ) {
                            errCode = "RN_22";
                        } else if (parsedData.errors === "Insurer not found") {
                            errCode = "RN_25";
                        }
                    }

                    updateObject = {
                        error_msg: MessageConstants.RENEWAL_NOTICE_ERROR[errCode],
                        error_code: errCode,
                        retry: data?.retry + 1,
                        status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                    };
                }
                const updatedDocument = await this.renewalNoticeRepository.update(data._id, updateObject);
                if (parsedData?.errors) {
                    return Promise.resolve({
                        message: "failure",
                    });
                }
                const duplicacyFound = await this.checkDuplicacyForMotor(parsedData.data, String(data?._id));
                if (duplicacyFound) {
                    return;
                }
            }
            return Promise.resolve({ message: "Success" });
        } catch (err) {
            this.logger.error("Renewal Notice setPolicyNumber", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async setTicketId(limit: number) {
        try {
            const leadsToProcess: IAdditionalRnData[] = await this.getLeadsToProcess(
                Constants.RENEWAL_NOTICE_CRON_CODES.MOTOR_SEARCH_ITMS,
                limit,
            );
            if (leadsToProcess.length <= 0) {
                return true;
            }
            const updateIds = map(leadsToProcess, "_id");

            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS },
            );

            for (const data of leadsToProcess) {
                try {
                    let ticketFound: any;
                    // RN_04 (booked policy found, but outside date range) must not be overwritten by a later
                    // search returning RN_05 (no records), otherwise the lead is misreported as "No lead found".
                    let bookedOutsideRange = false;
                    const trackSearchResult = (result: any) => {
                        if (result === MessageConstants.RENEWAL_NOTICE_ERROR.RN_04) {
                            bookedOutsideRange = true;
                        }
                        return result;
                    };

                    if (data?.policy_number) {
                        let policyNumber = data?.policy_number;
                        const regex = new RegExp("future", "i");

                        if (regex.test(data?.insurer_name)) {
                            policyNumber = policyNumber.split("-")[0];
                        }

                        const searchItmsCondition = { policyNumber };
                        const itmsTicketDetailsData = await this.searchTicketOnItms(data, searchItmsCondition);
                        ticketFound = trackSearchResult(await this.getEligibleItmsTicketData(itmsTicketDetailsData));
                    }

                    if (!ticketFound?.itms_ticket_id && data?.registration_number) {
                        let searchItmsCondition = { registrationNumber: data?.registration_number };
                        let itmsTicketDetailsData = await this.searchTicketOnItms(data, searchItmsCondition);

                        if (itmsTicketDetailsData?.length === 0) {
                            const registrationNum = data?.registration_number;
                            if (!/^\d{2}/.test(registrationNum.slice(2, 4))) {
                                const newRegNum = registrationNum.slice(0, 2) + "0" + registrationNum.slice(2);

                                searchItmsCondition = { registrationNumber: newRegNum };
                                itmsTicketDetailsData = await this.searchTicketOnItms(data, searchItmsCondition);
                            }
                        }

                        ticketFound = trackSearchResult(await this.getEligibleItmsTicketData(itmsTicketDetailsData));
                    }

                    if (!ticketFound?.itms_ticket_id && data?.engine_number) {
                        const searchItmsCondition = { engineNumber: data?.engine_number };
                        const itmsTicketDetailsData = await this.searchTicketOnItms(data, searchItmsCondition);
                        ticketFound = trackSearchResult(await this.getEligibleItmsTicketData(itmsTicketDetailsData));
                    }

                    if (!ticketFound?.itms_ticket_id && data?.chassis_number) {
                        const searchItmsCondition = { chassisNumber: data?.chassis_number };
                        const itmsTicketDetailsData = await this.searchTicketOnItms(data, searchItmsCondition);
                        ticketFound = trackSearchResult(await this.getEligibleItmsTicketData(itmsTicketDetailsData));
                    }

                    if (ticketFound?.itms_ticket_id && !data?.s3_url) {
                        // RN PDF failed earlier: save the ticket details and push the bitly, but keep the RN
                        // itself failed so it is never tagged and never wins a duplicacy check over a real PDF
                        ticketFound.cron_code = Constants.RENEWAL_NOTICE_CRON_CODES.SET_TICKET_ID;
                        ticketFound.retry = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_RETRY_MAX_COUNT + 1;
                        ticketFound.status = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE;
                        ticketFound.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_32;
                        ticketFound.error_code = "RN_32";
                        await this.renewalNoticeRepository.update(data?._id, ticketFound);
                        await this.handleInsurerBitlyAfterTicketSearch(data, ticketFound.policy_id);
                    } else if (ticketFound?.itms_ticket_id) {
                        ticketFound.cron_code = Constants.RENEWAL_NOTICE_CRON_CODES.SET_TICKET_ID;
                        ticketFound.retry = 0;
                        ticketFound.status = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS;
                        ticketFound.$unset = { error_msg: "", error_code: "" };
                        await this.renewalNoticeRepository.update(data?._id, ticketFound);

                        // ticket found: the insurer bitly (if any) can now go to LMW
                        await this.handleInsurerBitlyAfterTicketSearch(data, ticketFound.policy_id);

                        const duplicacyFound = await this.checkDuplicacyForMotor(ticketFound, String(data?._id));
                        if (duplicacyFound) {
                            continue;
                        }
                    } else if (bookedOutsideRange) {
                        const updateValue = {
                            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                            retry: data.retry + 1,
                            error_msg: MessageConstants.RENEWAL_NOTICE_ERROR.RN_04,
                            error_code: "RN_04",
                        };
                        await this.renewalNoticeRepository.update(data._id, updateValue);
                        await this.handleInsurerBitlyAfterTicketSearch(data);
                    } else {
                        const updateValue = {
                            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                            retry: data.retry + 1,
                            error_msg: MessageConstants.RENEWAL_NOTICE_ERROR.RN_05,
                            error_code: "RN_05",
                        };
                        await this.renewalNoticeRepository.update(data._id, updateValue);
                        await this.handleInsurerBitlyAfterTicketSearch(data);
                    }
                } catch (err) {
                    const updateValue: any = {
                        status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                        retry: data.retry + 1,
                    };
                    updateValue.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_20;
                    updateValue.error_code = "RN_20";
                    await this.renewalNoticeRepository.update(data._id, updateValue);
                    await this.handleInsurerBitlyAfterTicketSearch(data);
                }
            }
            return true;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ setTicketId ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async setPolicyNumberForSplittedPdf(limit: number) {
        try {
            const leadsToProcess: IAdditionalRnData[] = await this.getLeadsToProcess(
                Constants.RENEWAL_NOTICE_CRON_CODES.SPLITTED,
                limit,
            );
            if (leadsToProcess.length <= 0) {
                return true;
            }
            const updateIds = map(leadsToProcess, "_id");

            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS },
            );

            for (const data of leadsToProcess) {
                try {
                    const signedUrlObj = await this.getSignedUrlInputObject(data.s3_url);
                    const s3Url = await this.s3UtilityService.getSignedUrl(signedUrlObj);
                    const parsedData: any = await this.getParserData(s3Url, data);
                    let updateObject: any;

                    if (parsedData && parsedData.data) {
                        updateObject = this.getParserSuccessDbUpdateObject(
                            Constants.RENEWAL_NOTICE_CRON_CODES.MOTOR_SEARCH_ITMS,
                            parsedData,
                        );
                        await this.checkDuplicacyForMotor(parsedData.data, String(data?._id));
                    } else {
                        let errCode = "RN_01";
                        if (parsedData?.errors) {
                            if (
                                parsedData.errors ===
                                MessageConstants.RENEWAL_NOTICE_MESSAGE.SCANNED_PDF_FILE_NOT_SUPPORTED
                            ) {
                                errCode = "RN_22";
                            } else if (parsedData.errors === "Insurer not found") {
                                errCode = "RN_25";
                            } else if (parsedData.errors === "Details not found") {
                                errCode = "RN_23";
                            }
                        }
                        updateObject = {
                            error_msg: MessageConstants.RENEWAL_NOTICE_ERROR[errCode],
                            error_code: errCode,
                            retry: data?.retry + 1,
                            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                        };
                    }

                    await this.renewalNoticeRepository.update(data._id, updateObject);

                    // await this.checkDuplicacyForMotor(parsedData.data, String(data?._id));
                } catch (err) {
                    this.logger.error("Renewal Notice setPolicyNumberForSplittedPdf", err);
                    const updateValue: any = {
                        status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                        retry: data.retry + 1,
                        error_msg: MessageConstants.RENEWAL_NOTICE_ERROR.RN_21,
                        error_code: "RN_21",
                    };
                    await this.renewalNoticeRepository.update(data._id, updateValue);
                }
            }
            return true;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ setPolicyNumberForSplittedPdf ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendRnToItms(limit: number) {
        try {
            this.logHeap("renewalNotice:sendRnToItms:start");
            const allData: IAdditionalRnData[] = await this.getLeadsToProcess(
                Constants.RENEWAL_NOTICE_CRON_CODES.SET_TICKET_ID,
                limit,
            );
            if (allData.length <= 0) {
                return true;
            }
            const updateIds = map(allData, "_id");
            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS },
            ); // marking data in progress.
            for (const data of allData) {
                const errorUpdateObj: any = {
                    retry: 0,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                };
                try {
                    // no RN PDF (download/upload failed): never tag an empty document, stop retrying
                    if (!data.s3_url) {
                        await this.renewalNoticeRepository.update(data._id, {
                            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                            retry: Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_RETRY_MAX_COUNT + 1,
                            error_msg: MessageConstants.RENEWAL_NOTICE_ERROR.RN_32,
                            error_code: "RN_32",
                        });
                        continue;
                    }

                    const duplicacyFound = await this.checkDuplicacyForMotor(data, String(data?._id));
                    if (duplicacyFound) {
                        continue;
                    }

                    const s3Url = data.s3_url;
                    const itmsTicketId = data.itms_ticket_id;

                    const tagRnToItmsParams = await this.prepareTagItmsParams(s3Url, itmsTicketId, data);
                    const taggedResponse: any = await this.thirdPartyUtility.post2(tagRnToItmsParams);
                    if (taggedResponse && taggedResponse.data) {
                        const successUpdateObj = {
                            visit_id: taggedResponse.data?.uploadedDoc[0]?.visitId,
                            cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_ITMS,
                            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                            retry: 0,
                        };
                        const updateQuery = {
                            $set: successUpdateObj,
                            $unset: { error_msg: "", error_code: "" },
                        };
                        await this.renewalNoticeRepository.update(data._id, updateQuery);
                    } else {
                        errorUpdateObj.retry = data?.retry + 1;
                        errorUpdateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_07;
                        errorUpdateObj.error_code = "RN_07";
                        await this.renewalNoticeRepository.update(data._id, errorUpdateObj);
                    }
                } catch (err) {
                    this.logger.error("Renewal Notice sendRnToItms", err);
                    const updateValue: any = {
                        status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                        retry: data.retry + 1,
                    };
                    updateValue.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_12;
                    updateValue.error_code = "RN_12";
                    await this.renewalNoticeRepository.update(data._id, updateValue);
                }
            }
            this.logHeap("renewalNotice:sendRnToItms:end");
            return true;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ sendRnToItms ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendRnToLmw(limit: number) {
        try {
            this.logHeap("renewalNotice:sendRnToLmw:start");
            const allData = await this.getLeadsToProcess(Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_ITMS, limit);
            if (allData.length <= 0) {
                return true;
            }
            const updateIds = map(allData, "_id");
            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS },
            ); // marking data in progress.
            for (const data of allData) {
                if (
                    !data.vehicle_type ||
                    !Object.values(Constants.RENEWAL_VEHICLE_TYPE)
                        .map((item) => item.toLowerCase())
                        .includes(data.vehicle_type.toLowerCase())
                ) {
                    await this.renewalNoticeRepository.update(data._id, {
                        cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW,
                        status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                        retry: 0,
                    });
                    continue;
                }
                const updateObj: any = {
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                };
                try {
                    const policyId = data.policy_id;
                    const s3Url = data.s3_url;
                    if (data.policy_id && data.s3_url) {
                        const tagRnToLmwParams = await this.prepareTagLmwParams(policyId, s3Url, data);
                        const taggedResponse: any = await this.thirdPartyUtility.post2(tagRnToLmwParams);
                        if (
                            taggedResponse?.status === 200 &&
                            taggedResponse?.message === "Success" &&
                            taggedResponse?.data &&
                            taggedResponse?.data?.success.length
                        ) {
                            updateObj.cron_code = Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW;
                            updateObj.retry = 0;
                            updateObj.status = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS;
                            // producer communcation event
                            this.renewalNoticeCommProducer.produceRenewalNoticeCommEvent(
                                data,
                                Constants.PRODUCT_TYPE_MAPPING.motor,
                            );
                        } else {
                            updateObj.retry = data.retry + 1;
                            const errorDetails = this.getDynamicErrorDetails(data);
                            updateObj.error_msg = errorDetails.message;
                            updateObj.error_code = errorDetails.code;

                            // this.callItmsApiForLeadPush(data);
                        }
                    } else {
                        updateObj.retry = data.retry + 1;
                        updateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_14;
                        updateObj.error_code = "RN_14";
                    }
                } catch (err) {
                    this.logger.error("Renewal Notice sendRnToLmw", err);
                    updateObj.retry = data.retry + 1;
                    updateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_10;
                    updateObj.error_code = "RN_10";
                    continue;
                } finally {
                    await this.renewalNoticeRepository.update(data._id, { $set: updateObj });
                }
            }
            this.logHeap("renewalNotice:sendRnToLmw:end");
            return true;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ sendRnToLmw ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async raiseSplitRequest(data: IAdditionalRnData, pageSize: number) {
        try {
            const splitApiResult = await this.splitRequestApi(data, pageSize);
            let dbUpdateValue: any;
            if (splitApiResult.transactionId) {
                dbUpdateValue = {
                    cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.PENDING_SPLIT,
                    retry: 0,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                    parser_split_id: splitApiResult.transactionId,
                };
            } else {
                dbUpdateValue = {
                    retry: data?.retry + 1,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                };
            }
            await this.renewalNoticeRepository.update(data._id, dbUpdateValue);
            return true;
        } catch (err) {
            this.logger.error("Renewal Notice raiseSplitRequest", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateSplittedPdfs(body: any) {
        const returnData: any = {
            status: true,
            message: "",
            data: {},
        };
        try {
            const data = body?.data;
            if (data) {
                if (String(data.status) === Constants.RENEWAL_NOTICE_SPLITTING_STATUS.FAILED) {
                    const failedTransactionId = data.transactionIds;
                    if (failedTransactionId.length) {
                        await this.renewalNoticeRepository.updateMany(
                            { parser_split_id: { $in: failedTransactionId } },
                            { $set: { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE } },
                        );
                    }
                } else {
                    const updateStatus = [];
                    for (const key in data) {
                        if (Object.prototype.hasOwnProperty.call(data, key)) {
                            updateStatus.push(Number(key));
                        }
                    }
                    if (updateStatus.length) {
                        await this.renewalNoticeRepository.updateMany(
                            { parser_split_id: { $in: updateStatus } },
                            { $set: { cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT } },
                        );
                    }
                    const insertDocuments = [];
                    for (const transaction in data) {
                        if (Object.prototype.hasOwnProperty.call(data, transaction)) {
                            try {
                                if (Object.prototype.hasOwnProperty.call(data, transaction)) {
                                    if (data[transaction].length === 1 && data[transaction][0].length === 1) {
                                        if (updateStatus.length) {
                                            await this.renewalNoticeRepository.updateMany(
                                                { parser_split_id: transaction },
                                                { $set: { cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SPLITTED } },
                                            );
                                        }
                                    } else {
                                        const rnData = await this.renewalNoticeRepository.find(
                                            { parser_split_id: transaction },
                                            {},
                                        );
                                        for (const s3Urls of data[transaction]) {
                                            for (const s3Url of s3Urls) {
                                                const urlComponents = s3Url.split("/");
                                                const insertData: any = {
                                                    s3_url: s3Url?.split("?")[0],
                                                    cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SPLITTED,
                                                    business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor,
                                                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                                                    file_name: urlComponents.length
                                                        ? urlComponents[urlComponents.length - 1]?.split("?")[0]
                                                        : "",
                                                    insurer_name: rnData[0]?.insurer_name,
                                                    insurer_id: rnData[0]?.insurer_id,
                                                    broker_name: rnData[0]?.broker_name,
                                                    broker_id: rnData[0]?.broker_id,
                                                    itms_flag: rnData[0]?.itms_flag,
                                                    file_type: rnData[0]?.file_type,
                                                    rn_month: rnData[0]?.rn_month,
                                                    rn_year: rnData[0]?.rn_year,
                                                    parent_file_name: rnData[0]?.file_name,
                                                    retry: 0,
                                                    parser_split_id: transaction,
                                                };
                                                insertDocuments.push(insertData);
                                            }
                                        }
                                    }
                                }
                            } catch (e) {
                                continue;
                            }
                        }
                    }

                    await this.renewalNoticeRepository.createMany(insertDocuments);
                }
                returnData.data = MessageConstants.RENEWAL_NOTICE_MESSAGE.RENEWAL_NOTICE_NOTIFICATION_RECEIVED;
            }
            return returnData;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ updateSplittedPdfs ~ err:", err);
            returnData.status = "F";
            returnData.error = MessageConstants.SOMETHING_WENT_WRONG;
            return returnData;
        }
    }

    async getLeadsToProcess(
        cronCode: number,
        limit: number = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PROCESSING_LIMIT,
    ) {
        try {
            const findCondition: IRnFindCondition = {
                cron_code: cronCode,
                business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor,
                retry: { $lte: Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_RETRY_MAX_COUNT },
                status: {
                    $in: [
                        Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                        Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                    ],
                },
            };
            const searchOptions = {
                limit,
            };
            const leadsToProcess = await this.renewalNoticeRepository.find(findCondition, {}, searchOptions);
            return leadsToProcess;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ getLeadsToProcess ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async searchTicketOnItms(data: IAdditionalRnData, searchItmsCondition: any) {
        try {
            const requestData = this.getItmsSearchApiFilter(searchItmsCondition);

            if (requestData.error) {
                throw new Error(requestData.error);
            }
            // const itmsRecords = await this.itmsV1Service.findTicketDetailsViaItms(Constants.MODULE_NAMES.RENEWAL_NOTICE, requestData);
            const itmsRecords = await this.itmsPmsApiService.getMotorPolicylist(
                Constants.MODULE_NAMES.RENEWAL_NOTICE,
                requestData,
                data._id,
            );

            return itmsRecords;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ searchTicketOnItms ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    getItmsSearchApiFilter(searchItmsCondition: any) {
        const requestData: any = { isRenewal: 1 };

        if (searchItmsCondition?.ticketId && searchItmsCondition?.ticketId?.length) {
            requestData.requestedId = searchItmsCondition.ticketId;
        } else if (searchItmsCondition?.policyNumber && searchItmsCondition?.policyNumber?.length) {
            requestData.policyNo = searchItmsCondition.policyNumber;
        } else if (searchItmsCondition?.registrationNumber && searchItmsCondition?.registrationNumber?.length) {
            requestData.registrationNumber = searchItmsCondition.registrationNumber;
        } else if (searchItmsCondition?.engineNumber && searchItmsCondition?.engineNumber?.length) {
            requestData.engineNo = searchItmsCondition.engineNumber;
        } else if (searchItmsCondition?.chassisNumber && searchItmsCondition?.chassisNumber?.length) {
            requestData.chasisNo = searchItmsCondition.chassisNumber;
        } else {
            requestData.error = MessageConstants.RENEWAL_NOTICE_ERROR.RN_16;
        }

        return requestData;
    }

    async getEligibleItmsTicketData(itmsTicketData: IPmsMotorPolicyListResponse[]) {
        try {
            const today = new Date();
            const policyExpiryCheckRangeStart = moment().subtract(
                Constants.RENEWAL_NOTICE_CONSTANTS.POLICY_START_RANGE_DAYS,
                "days",
            );
            const policyExpiryCheckRangeEnd = moment().add(
                Constants.RENEWAL_NOTICE_CONSTANTS.POLICY_EXPIRY_RANGE_DAYS,
                "days",
            );
            let allTicketsFound = 0;

            for (const ticketData of itmsTicketData) {
                const tpPolicyEndDate = moment(ticketData?.tpPolicyEndDate);
                const odPolicyEndDate = ticketData?.odPolicyEndDate ? moment(ticketData.odPolicyEndDate) : false;
                const tpEndDateInRange =
                    tpPolicyEndDate >= policyExpiryCheckRangeStart && tpPolicyEndDate <= policyExpiryCheckRangeEnd;
                const odEndDateInRange =
                    odPolicyEndDate &&
                    odPolicyEndDate >= policyExpiryCheckRangeStart &&
                    odPolicyEndDate <= policyExpiryCheckRangeEnd;
                const motorBookedStatus = ticketData?.statusId;
                if (
                    motorBookedStatus === Constants.LEAD_PUSH_REPORT.MOTOR_BOOKED_STATUS &&
                    (tpEndDateInRange || odEndDateInRange)
                ) {
                    const itmsLeadData = {
                        itms_ticket_id: ticketData.id,
                        middle_ware_id: ticketData.middlewareId,
                        policy_id: ticketData.requestId,
                        registration_number: ticketData.registrationNo,
                        engine_number: ticketData.engineNo,
                        chassis_number: ticketData.chassisNo,
                        policy_number: ticketData.policyNumber,
                        source: ticketData?.policySource ?? "",
                        sub_source: ticketData?.policySubSource ?? "",
                        policy_start_date: ticketData.policyStartDate
                            ? moment(ticketData.policyStartDate).format("YYYY-MM-DD")
                            : "",
                        policy_end_date: ticketData.policyEndDate
                            ? moment(ticketData.policyEndDate).format("YYYY-MM-DD")
                            : "",
                        vehicle_type: Constants.RENEWAL_VEHICLE_TYPE[ticketData.vehicleType] ?? "",
                        vehicle_sub_type: ticketData.vehicleSubType || "",
                        itms_status:
                            ticketData.statusId && Number(ticketData.statusId) === 84 ? "Booked" : "Other than Booked",
                        dealer_name: `${ticketData?.dealerFirstName ?? ""} ${ticketData?.dealerLastName ?? ""}`.trim(),
                        dealer_gcd_id: ticketData?.dealerGcdId ?? "",
                        rn_month: ticketData?.policyEndDate ? moment(ticketData?.policyEndDate).format("MMMM") : "",
                        rn_year: ticketData?.policyEndDate ? moment(ticketData?.policyEndDate).format("YYYY") : "",
                    };

                    if (
                        itmsLeadData?.itms_ticket_id ||
                        itmsLeadData?.middle_ware_id ||
                        itmsLeadData?.policy_id ||
                        itmsLeadData?.registration_number ||
                        itmsLeadData?.engine_number ||
                        itmsLeadData?.chassis_number
                    ) {
                        return itmsLeadData;
                    }
                }
                allTicketsFound = 1;
            }
            const errorResponse =
                allTicketsFound === 1
                    ? MessageConstants.RENEWAL_NOTICE_ERROR.RN_04
                    : MessageConstants.RENEWAL_NOTICE_ERROR.RN_05;
            return errorResponse;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ getEligibleItmsTicketData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    getSignedUrlInputObject(s3UrlUnsigned: string) {
        const url = new URL(s3UrlUnsigned);
        const bucket = url.host.split(".")[0];
        const path = url.pathname.substring(1);
        const signedUrlObj = {
            key: path,
            bucketName: bucket,
        };
        return signedUrlObj;
    }

    async getParserData(s3Url: string, data: IAdditionalRnData) {
        try {
            const reqData = new FormData();
            reqData.append("policy_url", s3Url);
            reqData.append("type", "motor");
            const headers = {
                ...Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.HEADERS,
                ...reqData.getHeaders(),
            };
            const parserParams: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE.RENEWAL_NOTICE_POLICY_PARSER.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE.RENEWAL_NOTICE_POLICY_PARSER.URL,
                body: reqData,
                headers,
                leadId: data._id,
                timeout: Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE.RENEWAL_NOTICE_POLICY_PARSER.TIMEOUT,
            };
            const parsedData: any = await this.thirdPartyUtility.post2(parserParams);
            return parsedData;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ getParserData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    getParserSuccessDbUpdateObject(cronCode: number, parsedData: any) {
        const dbUpdateObject: any = {
            $set: {
                policy_number: parsedData?.data?.policy_number,
                insurer_name: parsedData?.data?.insurer_name,
                chassis_number: parsedData?.data?.chassis_number,
                insurer_id: parsedData?.data?.insurer_id,
                registration_number: parsedData?.data.registration_number?.replace(/[^a-zA-Z0-9]/g, "").toUpperCase(),
                engine_number: parsedData?.data?.engine_number,
                cron_code: cronCode,
                retry: 0,
                status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
            },
            $unset: { error_msg: "", error_code: "" },
        };

        const registrationNumber = parsedData?.data?.registration_number;
        dbUpdateObject.registration_number = registrationNumber?.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        return dbUpdateObject;
    }

    async getSplitSizeForInsurer(data: IAdditionalRnData) {
        try {
            const insurerName = data?.insurer_name;
            const brokeName = data?.broker_name;
            const configFindCondition: any = {
                config_name: Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PAGE_SIZE_CONFIG_NAME,
            };
            const config: any = await this.configRepository.find(configFindCondition);
            const configValue: any = config[0].config_value[brokeName];

            for (const [key, value] of Object.entries(configValue)) {
                const regex = new RegExp(key, "i");
                if (regex.test(insurerName)) {
                    return value;
                }
            }
            return -1;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ getSplitSizeForInsurer ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async splitRequestApi(data: IAdditionalRnData, pageSize: number) {
        try {
            const queryParams = {
                fileName: data.formatted_file_name,
                parentDirectory: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLParentFolder,
                pageSize,
                isCallbackSet: 1,
                notifyTo: Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PDF_NOTIFY_TO,
            };

            const thirdPartyRequestParam: ThirdPartyGetDto = {
                leadId: data._id,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.UTILS_SERVICE.SERVICE.SPLIT_PDF.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.UTILS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.UTILS_SERVICE.SERVICE.SPLIT_PDF.URL +
                    `${querystring.stringify(queryParams)}`,
                thirdPartyApiLogService: this.thirdPartyAPILogService,
            };

            const splitApiResult = await this.thirdPartyUtility.get2(thirdPartyRequestParam);
            return splitApiResult;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ splitRequestApi ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS013", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    formatandHandleIciciPolicyNumberByFilName(policyNumber: string) {
        let iciciPolicyNo = "";
        const policyNumberSize = policyNumber.length;
        if (policyNumberSize === 18) {
            iciciPolicyNo =
                policyNumber.slice(0, 4) +
                "/" +
                policyNumber.slice(4, 13) +
                "/" +
                policyNumber.slice(13, 15) +
                "/" +
                policyNumber.slice(15);
        } else if (policyNumberSize === 19) {
            iciciPolicyNo =
                policyNumber.slice(0, 4) +
                "/" +
                policyNumber.slice(4, 5) +
                "/" +
                policyNumber.slice(5, 14) +
                "/" +
                policyNumber.slice(14, 16) +
                "/" +
                policyNumber.slice(16);
        }
        return iciciPolicyNo;
    }

    async prepareTagItmsParams(s3Url: string, itmsTicketId: string, data: IAdditionalRnData) {
        try {
            const uploadObj: any = {
                docType: "renewal_notice",
                labelName: "renewal notice",
                file_path: s3Url,
            };
            const uploaded_images: any = [];
            uploaded_images.push(uploadObj);
            const reqData = {
                ticketType: Constants.PRODUCT_TYPE.MOTOR,
                ticketId: itmsTicketId,
                uploaded_images,
            };
            const tagRnToItmsParams: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.TAG_RENEWAL_NOTICE_TO_ITMS.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.TAG_RENEWAL_NOTICE_TO_ITMS.URL,
                body: reqData,
                headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                leadId: data._id,
            };
            return tagRnToItmsParams;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ prepareTagItmsParams ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS014", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async prepareTagLmwParams(policyId: string, s3Url: string, data: IAdditionalRnData) {
        try {
            const uploadObj: any = {
                prev_request_id: policyId,
                renewal_doc_url: s3Url,
            };
            const uploaded_images: any = [];
            uploaded_images.push(uploadObj);
            const tagRnToItmsParams: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.MOTOR_RN_TAG.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.MOTOR_RN_TAG.URL,
                body: uploaded_images,
                headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                leadId: data._id,
            };
            return tagRnToItmsParams;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ prepareTagLmwParams ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS015", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async insertSplittedPdfs(body: ISplitRnData) {
        try {
            const data = body?.data;
            const splitId = body?.split_id;
            if (body?.errors) {
                const errorMessage = body?.errors || "";
                let errorCode = "RN_18";
                if (errorMessage === MessageConstants.RENEWAL_NOTICE_MESSAGE.SCANNED_PDF_FILE_NOT_SUPPORTED) {
                    errorCode = "RN_22";
                }
                await this.updateSplitterFailures(splitId, errorCode, body.errors);
                return true;
            }
            if (data && data.length) {
                const insertDocuments = [];
                const rnData: IAdditionalRnData = await this.renewalNoticeRepository.updateOne(
                    { parser_split_id: splitId },
                    { $set: { cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.REDUNDANT } },
                );
                if (data.length === 1) {
                    await this.renewalNoticeRepository.updateOne(
                        { parser_split_id: splitId },
                        { $set: { cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SPLITTED } },
                    );
                } else {
                    try {
                        for (const s3Url of data) {
                            const fileName = s3Url.split("/").pop()?.split("?")[0];
                            const insertData: any = {
                                s3_url: s3Url?.split("?")[0],
                                cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SPLITTED,
                                business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor,
                                status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                                file_name: fileName || "",
                                parent_file_name: rnData?.file_name || "",
                                insurer_name: rnData?.insurer_name,
                                insurer_id: rnData?.insurer_id,
                                broker_name: rnData?.broker_name,
                                broker_id: rnData?.broker_id,
                                itms_flag: rnData?.itms_flag,
                                file_type: rnData?.file_type,
                                retry: 0,
                                rn_month: rnData?.rn_month,
                                rn_year: rnData?.rn_year,
                                parser_split_id: splitId,
                            };
                            insertDocuments.push(insertData);
                        }
                        await this.renewalNoticeRepository.createMany(insertDocuments);
                    } catch (e) {
                        await this.updateSplitterFailures(splitId, "RN_18");
                    }
                }
            } else {
                await this.updateSplitterFailures(splitId, "RN_17");
            }
            return true;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ insertSplittedPdfs ~ err:", err);
            await this.updateSplitterFailures(body?.split_id, "RN_18");
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS016", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async updateSplitterFailures(splitId: string, error_code: string, errorMessage = "") {
        try {
            await this.renewalNoticeRepository.updateMany(
                {
                    parser_split_id: splitId,
                },
                {
                    $set: {
                        cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.PENDING_SPLIT,
                        status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                        error_msg: errorMessage ? errorMessage : MessageConstants.RENEWAL_NOTICE_ERROR[error_code],
                        error_code: error_code,
                    },
                },
            );
            return true;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ updateSplitterFailures ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS017", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendRnForSplitInParser(data: IAdditionalRnData) {
        try {
            const parserSplitApiResult = await this.parserSplitRequestApi(data);
            let dbUpdateValue: any;
            if (parserSplitApiResult && parserSplitApiResult.data) {
                dbUpdateValue = {
                    cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.PENDING_SPLIT,
                    retry: 0,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                    parser_split_id: parserSplitApiResult.data,
                };
            } else {
                dbUpdateValue = {
                    retry: data?.retry + 1,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                };
            }
            await this.renewalNoticeRepository.update(data._id, dbUpdateValue);
            return true;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ sendRnForSplitInParser ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS018", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async parserSplitRequestApi(data: IAdditionalRnData) {
        try {
            const reqData = new FormData();
            reqData.append("policy_url", data.s3_url);
            reqData.append("file_name", data.formatted_file_name);
            reqData.append("insurer_id", data.insurer_id);
            const headers = {
                ...Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.HEADERS,
                ...reqData.getHeaders(),
            };

            const thirdPartyRequestParam: ThirdPartyPostDto = {
                leadId: data._id,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE.RENEWAL_NOTICE_POLICY_SPLITTER.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.PARSER_API.SERVICE.RENEWAL_NOTICE_POLICY_SPLITTER.URL,
                body: reqData,
                headers,
                thirdPartyApiLogService: this.thirdPartyAPILogService,
            };

            const splitApiResult = await this.thirdPartyUtility.post2(thirdPartyRequestParam);
            return splitApiResult;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ parserSplitRequestApi ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS019", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async checkDuplicacyForMotor(data: IRenewalNoticeDuplicacyCheck, currentDocId: string) {
        try {
            // false = go with the current flow
            // true = stop the current flow

            const projectionObj = {
                _id: 1,
                status: 1,
                cron_code: 1,
                retry: 1,
            };

            const conditionObj = {
                business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor,
            };

            let documents: RenewalNoticeDocument[] = [];

            if (data.itms_ticket_id) {
                documents = await this.renewalNoticeRepository.find(
                    { ...conditionObj, itms_ticket_id: data.itms_ticket_id },
                    projectionObj,
                );
            }
            if (documents.length === 0 && data.policy_number) {
                documents = await this.renewalNoticeRepository.find(
                    { ...conditionObj, policy_number: data.policy_number },
                    projectionObj,
                );
            }
            if (documents.length === 0 && data.registration_number) {
                documents = await this.renewalNoticeRepository.find(
                    { ...conditionObj, registration_number: data.registration_number },
                    projectionObj,
                );
            }
            if (documents.length === 0 && data.chassis_number) {
                documents = await this.renewalNoticeRepository.find(
                    { ...conditionObj, chassis_number: data.chassis_number },
                    projectionObj,
                );
            }
            if (documents.length === 0 && data.engine_number) {
                documents = await this.renewalNoticeRepository.find(
                    { ...conditionObj, engine_number: data.engine_number },
                    projectionObj,
                );
            }

            if (!documents || documents.length < 2) {
                return false;
            }
            const duplicateLeadIds = [];
            for (const document of documents) {
                if (String(document._id) === currentDocId) continue;

                if (document.status !== Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE) {
                    await this.markAllRedundantExceptOne(documents, document._id);
                    return true;
                }

                duplicateLeadIds.push(document._id);
            }

            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: duplicateLeadIds } },
                {
                    cron_code: -1,
                    redundancy_reason: MessageConstants.RENEWAL_NOTICE_MESSAGE.RENEWAL_NOTICE_DUPLICATE_DOCUMENT,
                },
            );
            return false;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS020", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async markAllRedundantExceptOne(documents: RenewalNoticeDocument[], documentId: string) {
        try {
            const documentLeadIds = documents.map((doc) => String(doc._id));
            const filteredDocuments = documentLeadIds.filter((doc) => String(doc) !== String(documentId));

            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: filteredDocuments } },
                {
                    cron_code: -1,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                    redundancy_reason: MessageConstants.RENEWAL_NOTICE_MESSAGE.RENEWAL_NOTICE_DUPLICATE_DOCUMENT,
                },
            );
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMS021", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async callItmsApiForLeadPush(data: IAdditionalRnData) {
        try {
            // check if data.policy_end_date is in range of T, T+90, using moment lib
            const policyEndDate = moment(data.policy_end_date);
            const currentDate = moment();
            const dateDiff = DateUtility.getDateDifference(currentDate, policyEndDate, "days");
            if (dateDiff > 90) {
                return false;
            }
            const motorLead = await this.motorLeadRepository.findOne({ itms_ticket_id: Number(data.policy_id) });
            if (motorLead) {
                return false;
            }

            const itmsApiResult = await this.itmsPmsApiService.pushSpecificLead(
                Constants.MODULE_NAMES.RENEWAL_NOTICE,
                {
                    itms_ticket_id: data.itms_ticket_id,
                },
                data._id,
            );
            if (itmsApiResult.status === 200) {
                return true;
            }
            return false;
        } catch (err) {
            this.logger.error("MotorRenewalNoticeService ~ callItmsApiForLeadPush ~ err:", err);
            return false;
        }
    }

    private getDynamicErrorDetails(data: IAdditionalRnData): { message: string; code: string } {
        try {
            if (!data.policy_end_date) {
                return {
                    message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_09,
                    code: "RN_09",
                };
            }

            const policyEndDate = moment(data.policy_end_date, "YYYY-MM-DD");
            const today = moment();

            if (!policyEndDate.isValid()) {
                return {
                    message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_09,
                    code: "RN_09",
                };
            }

            const daysDifference = policyEndDate.diff(today, "days");

            // If policy end date is more than 75 days in the future
            if (daysDifference >= 75) {
                return {
                    message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_31,
                    code: "RN_31",
                };
            }

            // Return default error message for all other cases
            return {
                message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_09,
                code: "RN_09",
            };
        } catch (error) {
            this.logger.error("MotorRenewalNoticeService ~ getDynamicErrorDetails ~ error:", error);
            return {
                message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_09,
                code: "RN_09",
            };
        }
    }
}
