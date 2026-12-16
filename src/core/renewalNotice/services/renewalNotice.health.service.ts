import { Injectable } from "@nestjs/common";
import {
    IAdditionalRnData,
    IRenewalNoticeDuplicacyCheck,
    IRnFindCondition,
} from "../interfaces/renewalNoticeModule.interface";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { RenewalNoticeRepository } from "../repositories/renewalNoticeModule.repository";
import { Constants } from "src/config/constants/constants";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import FormData from "form-data";
import { ThirdPartyGetDto, ThirdPartyPostDto, ThirdPartyPutDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import moment = require("moment-timezone");
import { map } from "lodash";
import { RenewalNoticeDocument } from "../schema/renewalNoticeModule.schema";
import { RenewalNoticeCommunicationService } from "../../communication/service/renewal-notice-communication.service";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";

@Injectable()
export class HealthRenewalNoticeService {
    constructor(
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
        private readonly s3UtilityService: S3UtilityService,
        private readonly thirdPartyAPILogService: ThirdPartyApiLogService,
        private readonly thirdPatyUtility: ThirdPartyUtility,
        private readonly renewalNoticeCommProducer: RenewalNoticeCommunicationService,
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly itmsPmsApiService: ItmsPmsAPIService,
    ) {}

    async setPolicyNumber(limit: number) {
        try {
            const allData: IAdditionalRnData[] = await this.getLeadsToProcess(
                Constants.RENEWAL_NOTICE_CRON_CODES.NEW,
                limit,
            );
            if (allData.length <= 0) {
                return true;
            }
            const updateIds = map(allData, "_id");
            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS },
            );
            for (const data of allData) {
                const errorUpdateObj: any = {
                    retry: data?.retry + 1,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                    error_msg: MessageConstants.RENEWAL_NOTICE_ERROR.RN_01,
                    error_code: "RN_01",
                };
                try {
                    const { ticketUpdated, itmsTicketId } = await this.searchOnItmsByFileNameOrSheetPolicyNumber(data);

                    const isRnPremiumInsurer = Constants.RN_PREMIUM_PARSING_FOR_INSURER_IDS.includes(data.insurer_id);

                    // Signed URL is needed when calling getParserData:
                    //   - Flow 1: only when ticketUpdated and insurer is in RN_PREMIUM_PARSING_FOR_INSURER_IDS
                    //   - Flow 2: always (ticket not found, need to parse)
                    let s3Url: string;
                    if (!ticketUpdated || isRnPremiumInsurer) {
                        const signedUrlObj = await this.getSignedUrlInputObject(data.s3_url);
                        s3Url = await this.s3UtilityService.getSignedUrl(signedUrlObj);
                    }

                    // Flow 1: ticket already found — call parser only for premium-parsing insurers
                    if (ticketUpdated) {
                        if (isRnPremiumInsurer) {
                            const parsedData: any = await this.getParserData(s3Url, data);
                            if (parsedData?.data?.premium) {
                                await this.renewalNoticeRepository.update(data._id, {
                                    $set: { rn_parsed_premium: parsedData.data.premium },
                                });
                                if (itmsTicketId) {
                                    await this.updateHealthLeadWithPremium(itmsTicketId, parsedData.data.premium);
                                }
                            }
                        }
                        continue;
                    }

                    // Parser path (ticket not found by filename/sheet_policy_number)
                    const parsedData: any = await this.getParserData(s3Url, data);
                    if (parsedData?.errors) {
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
                        errorUpdateObj.error_code = errCode;
                        errorUpdateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR[errCode];

                        await this.renewalNoticeRepository.update(data._id, errorUpdateObj);
                        continue;
                    }

                    if (parsedData?.data) {
                        const successUpdateObj: any = {
                            policy_number: parsedData.data.policy_number,
                            insurer_name: parsedData.data.insurer_name,
                            insurer_id: parsedData.data.insurer_id,
                            cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.HEALTH_SEARCH_ITMS,
                            retry: 0,
                            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                        };

                        if (parsedData.data.premium) {
                            successUpdateObj.rn_parsed_premium = parsedData.data.premium;
                        }

                        await this.renewalNoticeRepository.update(data._id, {
                            $set: successUpdateObj,
                            $unset: { error_msg: "", error_code: "" },
                        });

                        await this.checkDuplicacyForHealth(parsedData.data, String(data._id));
                    } else {
                        await this.renewalNoticeRepository.update(data._id, errorUpdateObj);
                    }
                } catch (e) {
                    console.error("Error processing data:", data._id, e);
                    let catchErrCode = "RN_02";
                    try {
                        const err: any = e;
                        const detail = typeof err?.detail === "string" ? JSON.parse(err.detail) : err?.detail;
                        const errors = detail?.response?.errors;
                        if (errors === "Insurer not found") {
                            catchErrCode = "RN_25";
                        } else if (errors === "Details not found") {
                            catchErrCode = "RN_23";
                        }
                    } catch (_) {}
                    errorUpdateObj.error_code = catchErrCode;
                    errorUpdateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR[catchErrCode];
                    await this.renewalNoticeRepository.update(data._id, errorUpdateObj);
                }
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getLeadsToProcess(
        cronCode: number,
        limit: number = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PROCESSING_LIMIT,
    ) {
        try {
            const findCondition: IRnFindCondition = {
                cron_code: cronCode,
                business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.health,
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
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async searchOnItmsByFileNameOrSheetPolicyNumber(
        data: IAdditionalRnData,
    ): Promise<{ ticketUpdated: boolean; itmsTicketId?: string }> {
        try {
            const fileName = data.file_name;
            const searchValue =
                data.file_type === Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.EXCEL
                    ? data.sheet_policy_number
                    : fileName.replace(/\.pdf$/i, "");
            const itmsFlag = data.itms_flag;
            const response: any = await this.searchTicketOnITMS(searchValue, data, itmsFlag);

            if (response && response.records && response.totalCount > 0) {
                const { ticketFound, itmsTicketId } = await this.checkandUpdateFetchedData(data, response);
                if (ticketFound) {
                    return { ticketUpdated: true, itmsTicketId };
                }
            }
            return { ticketUpdated: false };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getSignedUrlInputObject(s3UrlUnsigned: string) {
        try {
            const url = new URL(s3UrlUnsigned);
            const bucket = url.host.split(".")[0];
            const path = url.pathname.substring(1);
            const signedUrlObj = {
                key: path,
                bucketName: bucket,
            };
            return signedUrlObj;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getParserData(s3Url: string, data: IAdditionalRnData) {
        try {
            const reqData = new FormData();
            reqData.append("policy_url", s3Url);
            reqData.append("type", Constants.PRODUCT_TYPE_MAPPING.health);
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
            const parsedData: any = await this.thirdPatyUtility.post2(parserParams);
            return parsedData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async setTicketId(limit: number) {
        try {
            const allData: IAdditionalRnData[] = await this.getLeadsToProcess(
                Constants.RENEWAL_NOTICE_CRON_CODES.HEALTH_SEARCH_ITMS,
                limit,
            );
            if (allData.length <= 0) {
                return true;
            }
            const updateIds = map(allData, "_id");
            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS },
            );
            for (const data of allData) {
                const errorUpdateObj: any = {
                    retry: 0,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                };
                try {
                    const policyNumber = data.policy_number;
                    const itmsResponse: any = await this.searchTicketOnITMS(policyNumber, data);
                    if (itmsResponse && itmsResponse.records && itmsResponse.totalCount > 0) {
                        const { ticketFound, itmsTicketId } = await this.checkandUpdateFetchedData(data, itmsResponse);
                        if (ticketFound) {
                            const isRnPremiumInsurer = Constants.RN_PREMIUM_PARSING_FOR_INSURER_IDS.includes(
                                data.insurer_id,
                            );
                            if (isRnPremiumInsurer && data.rn_parsed_premium && itmsTicketId) {
                                await this.updateHealthLeadWithPremium(itmsTicketId, data.rn_parsed_premium);
                            }
                        } else {
                            errorUpdateObj.retry = data?.retry + 1;
                            errorUpdateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_04;
                            errorUpdateObj.error_code = "RN_04";

                            await this.renewalNoticeRepository.update(data._id, errorUpdateObj);
                        }
                    } else {
                        errorUpdateObj.retry = data?.retry + 1;
                        errorUpdateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_05;
                        errorUpdateObj.error_code = "RN_05";
                        await this.renewalNoticeRepository.update(data._id, errorUpdateObj);
                    }
                } catch (e) {
                    errorUpdateObj.retry = data?.retry + 1;
                    errorUpdateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_06;
                    errorUpdateObj.error_code = "RN_06";
                    await this.renewalNoticeRepository.update(data._id, errorUpdateObj);
                    continue;
                }
            }
            return Promise.resolve(true);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async searchTicketOnITMS(
        searchValue: string,
        data: IAdditionalRnData,
        itms_flag: number = Constants.RENEWAL_NOTICE_ITMS_FLAG.NO,
    ) {
        try {
            const reqParams: any = {
                filters:
                    itms_flag === Constants.RENEWAL_NOTICE_ITMS_FLAG.YES
                        ? { ticketId: searchValue, isRenewal: 1, isLatest: 1 }
                        : { policyNumber: searchValue, isRenewal: 1, isLatest: 1 },
                productType: Constants.PRODUCT_TYPE.HEALTH,
            };
            const url =
                Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.HEALTH_FETCH_DETAILS.URL +
                `?filters=${encodeURIComponent(JSON.stringify(reqParams.filters))}` +
                `&productType=${reqParams.productType}`;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyAPILogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.HEALTH_FETCH_DETAILS.API_NAME,
                headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                leadId: data._id,
                url,
            };
            const itmsResponse: any = await this.thirdPatyUtility.get2(params);
            return itmsResponse;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async checkandUpdateFetchedData(
        data: any,
        response: any,
    ): Promise<{ ticketFound: boolean; itmsTicketId?: string }> {
        try {
            const policyExpiryCheckRangeStart = moment().subtract(
                Constants.RENEWAL_NOTICE_CONSTANTS.POLICY_START_RANGE_DAYS,
                "days",
            );
            const policyExpiryCheckRangeEnd = moment().add(
                Constants.RENEWAL_NOTICE_CONSTANTS.POLICY_EXPIRY_RANGE_DAYS,
                "days",
            );
            const allRecords = response.records;

            for (const key in allRecords) {
                if (
                    Object.prototype.hasOwnProperty.call(allRecords, key) &&
                    key !== "chequeReconStatus" &&
                    key !== "showChequeReconActions"
                ) {
                    const ticketData = allRecords[key];
                    if (!ticketData.policyEndDate || !ticketData.policyEndDate.date) {
                        continue;
                    }
                    const policyEndDate = moment(ticketData?.policyEndDate?.date);

                    if (
                        policyEndDate >= policyExpiryCheckRangeStart &&
                        policyEndDate <= policyExpiryCheckRangeEnd &&
                        ticketData?.status === Constants.ITMS_CASE_BOOKED_STATUS
                    ) {
                        const successUpdateObj = {
                            itms_ticket_id: ticketData.tId,
                            policy_number: ticketData.policyNumber,
                            source: ticketData.source,
                            sub_source: ticketData.subSource,
                            policy_start_date: ticketData.policyStartDate?.date
                                ? moment(ticketData.policyStartDate?.date).format("YYYY-MM-DD")
                                : "",
                            policy_end_date: ticketData.policyEndDate?.date
                                ? moment(ticketData.policyEndDate?.date).format("YYYY-MM-DD")
                                : "",
                            itms_status: ticketData.statusName || ticketData.status || "",
                            dealer_name: `${ticketData.dealerFirstName ?? ""} ${
                                ticketData.dealerLastName ?? ""
                            }`.trim(),
                            dealer_gcd_id: ticketData.dealerGcdId ? ticketData.dealerGcdId : "",
                            cron_code: Constants.RENEWAL_NOTICE_CRON_CODES.SET_TICKET_ID,
                            retry: 0,
                            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
                        };
                        const updateQuery = {
                            $set: successUpdateObj,
                            $unset: {
                                error_msg: "",
                                error_code: "",
                            },
                        };
                        await this.renewalNoticeRepository.update(data._id, updateQuery);

                        await this.checkDuplicacyForHealth(data, String(data._id));
                        return { ticketFound: true, itmsTicketId: ticketData.tId };
                    }
                }
            }
            return { ticketFound: false };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendRnToItms(limit: number) {
        try {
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
            );
            for (const data of allData) {
                const errorUpdateObj: any = {
                    retry: 0,
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                };
                try {
                    const s3Url = data.s3_url;
                    const itmsTicketId = data.itms_ticket_id;

                    const tagRnToItmsParams = await this.prepareTagItmsParams(s3Url, itmsTicketId, data);
                    const taggedResponse: any = await this.thirdPatyUtility.post2(tagRnToItmsParams);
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
                } catch (e) {
                    errorUpdateObj.retry = data?.retry + 1;
                    errorUpdateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_08;
                    errorUpdateObj.error_code = "RN_08";

                    await this.renewalNoticeRepository.update(data._id, errorUpdateObj);
                    continue;
                }
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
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
                ticketType: Constants.PRODUCT_TYPE.HEALTH,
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
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendRnToLmw(limit: number) {
        try {
            const allData = await this.getLeadsToProcess(Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_ITMS, limit);
            if (allData.length <= 0) {
                return true;
            }
            const updateIds = map(allData, "_id");
            await this.renewalNoticeRepository.updateMany(
                { _id: { $in: updateIds } },
                { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS },
            );
            for (const data of allData) {
                const updateObj: any = {
                    status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
                };
                try {
                    const reqBody = {
                        visitId: data.visit_id,
                        renewalNoticeUrl: data.s3_url,
                    };

                    const tagRnToLmwParams: ThirdPartyPutDto = {
                        thirdPartyApiLogService: this.thirdPartyAPILogService,
                        apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.RENEWAL_NOTICE_TAG_LMW.API_NAME,
                        url:
                            Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL +
                            Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.RENEWAL_NOTICE_TAG_LMW.URL,
                        body: reqBody,
                        headers: {
                            "content-type": "application/json",
                        },
                        leadId: data._id,
                    };
                    const response = await this.thirdPatyUtility.put(tagRnToLmwParams);
                    if (response && response.result && response.result.renewal_doc_url) {
                        updateObj.cron_code = Constants.RENEWAL_NOTICE_CRON_CODES.SEND_TO_LMW;
                        updateObj.retry = 0;
                        updateObj.status = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS;
                        // producer communcation event
                        this.renewalNoticeCommProducer.produceRenewalNoticeCommEvent(
                            data,
                            Constants.PRODUCT_TYPE_MAPPING.health,
                        );
                    } else {
                        updateObj.retry = data.retry + 1;
                        updateObj.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_09;
                        updateObj.error_code = "RN_09";
                    }
                } catch (e) {
                    updateObj.retry = data.retry + 1;
                    const errorDetails = this.getDynamicErrorDetails(data);
                    updateObj.error_msg = errorDetails.message;
                    updateObj.error_code = errorDetails.code;
                    this.callItmsApiForLeadPush(data);

                    continue;
                } finally {
                    await this.renewalNoticeRepository.update(data._id, { $set: updateObj });
                }
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNHS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async checkDuplicacyForHealth(data: IRenewalNoticeDuplicacyCheck, currentDocId: string) {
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
                business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.health,
            };

            let documents: RenewalNoticeDocument[] = [];

            if (data.tId) {
                documents = await this.renewalNoticeRepository.find(
                    { ...conditionObj, itms_ticket_id: data.tId },
                    projectionObj,
                );
            }
            if (documents.length === 0 && data.policy_number) {
                documents = await this.renewalNoticeRepository.find(
                    { ...conditionObj, policy_number: data.policy_number },
                    projectionObj,
                );
            }

            if (!documents || documents.length < 2) {
                return false;
            }

            const duplicateLeadIds = [];
            for (const document of documents) {
                if (document._id === currentDocId) continue;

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

    private getDynamicErrorDetails(data: IAdditionalRnData): { message: string; code: string } {
        try {
            if (!data.policy_end_date) {
                return {
                    message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_10,
                    code: "RN_10",
                };
            }

            const policyEndDate = moment(data.policy_end_date, "YYYY-MM-DD");
            const today = moment();

            if (!policyEndDate.isValid()) {
                return {
                    message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_10,
                    code: "RN_10",
                };
            }

            const daysDifference = policyEndDate.diff(today, "days");

            // If policy end date is more than 60 days in the future
            if (daysDifference >= 60) {
                return {
                    message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_31,
                    code: "RN_31",
                };
            }

            // Return default error message for all other cases
            return {
                message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_10,
                code: "RN_10",
            };
        } catch (error) {
            return {
                message: MessageConstants.RENEWAL_NOTICE_ERROR.RN_10,
                code: "RN_10",
            };
        }
    }

    private async callItmsApiForLeadPush(data: IAdditionalRnData) {
        try {
            const healthLead = await this.healthLeadRepository.findOne({ itms_ticket_id: Number(data.itms_ticket_id) });
            if (healthLead) {
                return false;
            }
            const itmsApiResult = await this.itmsPmsApiService.pushSpecificLeadForHealth(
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
            return false;
        }
    }

    private async updateHealthLeadWithPremium(
        itmsTicketId: string,
        premiumData: Record<string, number>,
    ): Promise<void> {
        try {
            await this.healthLeadRepository.updateMany(
                { itms_ticket_id: Number(itmsTicketId) },
                { $set: { rn_parsed_premium: premiumData } },
            );
        } catch (err) {
            console.error("Error updating health lead premium for ticket:", itmsTicketId, err);
        }
    }
}
