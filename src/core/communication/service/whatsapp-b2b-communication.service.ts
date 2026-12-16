import { Inject, Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import {
    InputDto,
    IWhatsappB2BCommHelperData,
    IWhatsappB2BCommunicationData,
} from "../interfaces/communication.interface";
import { WhatsappB2BCommunicationRepository } from "../repositories/whatsappb2b.communication.repository";
import {
    UploadWhatsAppB2BCommunicationQueryDto,
    WhatsappB2BCommunicationHeadersDto,
    WhatsappB2BCommunicationParamsDto,
    WhatsappB2BCommunicationQueryDto,
} from "../dto/communication.dto";
import path, { join } from "path";
import * as xlsx from "xlsx";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ILooseObject } from "src/helper/Utils";
import moment = require("moment-timezone");
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { IHealthLeadDoc } from "src/core/healthLead/interfaces/healthLead.interface";
import { IMotorLeadDoc } from "src/core/motorLead/interfaces/motorLead.interface";
import documentServiceUpload from "src/lib/documentServiceUtility.lib";
import { IPmsMotorPolicyListResponse } from "src/core/common/interfaces/IItmsPmsAPI.interface";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import ItmsApiV1Service from "src/core/common/services/itmsV1ApiService";
import { EncryptionService } from "src/core/common/services/encryption.service";
import SlackNotify from "src/core/common/services/slackNotify.service";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { LmwApiService } from "src/core/common/services/lmwApiService";
import { ItmsUtilsService } from "src/core/common/services/itmsUtilsService";
import { AuthorizeMiddleware } from "src/middlewares/authorize.middleware";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";

@Injectable()
export class WhatsAppB2BCommunicationService {
    // This service is used for whatsapp b2b communication for whatsapp blast to customers via dashboard
    constructor(
        private readonly whatsappB2BCommunicationRepository: WhatsappB2BCommunicationRepository,
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly thirdPartyApiLogService: ThirdPartyApiLogService,
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly itmsPmsApiService: ItmsPmsAPIService,
        private readonly itmsV1Service: ItmsApiV1Service,
        private readonly encryptionService: EncryptionService,
        private readonly slackNotify: SlackNotify,
        private readonly lmwApiService: LmwApiService,
        private readonly itmsUtilsService: ItmsUtilsService,
        private readonly authorizationMiddleware: AuthorizeMiddleware,
        private readonly utmTrackerService: UTMTrackerService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly constantBasePath = Constants.WHATSAPP_B2B_COMMUNICATION_CONFIG;
    async upload(
        inputData: InputDto<
            UploadWhatsAppB2BCommunicationQueryDto,
            Express.Multer.File,
            WhatsappB2BCommunicationParamsDto,
            WhatsappB2BCommunicationHeadersDto
        >,
    ) {
        try {
            const file = inputData.file;
            const productType = inputData?.param?.productType;
            if (!file) {
                throw ResponseFormatter.getFormattedError("WB2CC0001", MessageConstants.FILE_NOT_FOUND);
            }

            const fileExtension = path.extname(file.originalname);
            if (fileExtension !== ".xlsx" && fileExtension !== ".xls") {
                throw ResponseFormatter.getFormattedError("WB2CC0002", MessageConstants.INCORRECT_FILE_FORMAT);
            }

            await this.saveSheetData(file, inputData.headers, productType);

            return Promise.resolve({
                success: true,
                message: "Upload Success",
            });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CC0003", MessageConstants.INTERNAL_ERROR, ""),
            );
        }
    }

    async saveSheetData(file: Express.Multer.File, reqData: WhatsappB2BCommunicationHeadersDto, productType: string) {
        try {
            const preparedData: IWhatsappB2BCommunicationData[] = await this.validateAndSaveSheetData(
                reqData,
                file,
                productType,
            );
            const chunkSize = this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_SHEET_LIMIT;
            for (let j = 0; j < preparedData.length; j += chunkSize) {
                try {
                    const chunk = preparedData.slice(j, j + chunkSize);
                    await this.whatsappB2BCommunicationRepository.createMany(chunk);
                } catch (e) {
                    continue;
                }
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CC0006", MessageConstants.INTERNAL_ERROR, ""),
            );
        }
    }

    async validateAndSaveSheetData(
        reqData: WhatsappB2BCommunicationHeadersDto,
        file: Express.Multer.File,
        productType: string,
    ) {
        try {
            const workbook = xlsx.read(file.buffer, { type: "buffer" });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            const sheetData = xlsx.utils.sheet_to_json(sheet);
            const rowData: string[] = xlsx.utils.sheet_to_json(sheet, { header: 1 })[0] as string[];

            const columnConstantPath = this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_SHEET_COLUMNS;
            const expectedHeaders = [
                columnConstantPath.ITMS_TICKET_ID,
                columnConstantPath.ADVISOR_EMAIL,
                columnConstantPath.MOBILE,
                columnConstantPath.WHATSAPP_TEMPLATE_NAME,
                columnConstantPath.USER_TYPE,
                columnConstantPath.PAYMENT_LINK,
            ];

            const headersExist = expectedHeaders.every((header) => rowData.includes(header));
            if (!headersExist) {
                throw ResponseFormatter.getFormattedError(
                    "WB2CC0004",
                    MessageConstants.VALIDATION_ERROR + " Required Columns Not Found",
                );
            }
            const preparedData: IWhatsappB2BCommunicationData[] = await this.prepareSheetData(
                reqData,
                sheetData,
                file,
                productType,
            );
            return preparedData;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CC0005", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async getDetailsFromItms(itms_ticket_id: number, productType: string) {
        try {
            let formatData: IWhatsappB2BCommHelperData = {};
            const filters = { requestedId: itms_ticket_id };
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                const itmsResponse: IPmsMotorPolicyListResponse[] = await this.itmsPmsApiService.getMotorPolicylist(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    filters,
                );
                if (itmsResponse.length === 0) {
                    return {};
                }

                const data = itmsResponse[0];
                if (!data.custMobile) return {};
                let decryptObj: any = {
                    phone_number: data.custMobile,
                };
                decryptObj = await this.encryptionService.getDecrypt(decryptObj, String(itms_ticket_id));

                formatData = {
                    itms_ticket_id,
                    visit_id: data.middlewareId,
                    customer_name: data.custFirstName + " " + data.custLastName,
                    mobile_number: decryptObj.phone_number,
                    policy_end_date: String(moment(data.policyEndDate).format("YYYY-MM-DD")),
                    registration_number: data.registrationNo,
                    policy_number: data.policyNumber,
                };
                return formatData;
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                const itmsResponse = await this.itmsV1Service.getHealthPolicyDetails(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    filters,
                );
                if (itmsResponse?.records?.length === 0 || itmsResponse?.totalCount === 0) {
                    return {};
                }
                const data = itmsResponse?.records[0];

                if (!data.mobile_number) {
                    return {};
                }
                let decryptObj: any = {
                    phone_number: data.mobile,
                };
                decryptObj = await this.encryptionService.getDecrypt(decryptObj, String(itms_ticket_id));

                formatData = {
                    itms_ticket_id: data.ticketId,
                    visit_id: data.middlewareId,
                    customer_name: data.name,
                    mobile_number: decryptObj.phone_number,
                    policy_end_date: String(moment(data.policyEndDate.date).format("YYYY-MM-DD")),
                    policy_number: data.policyNumber,
                };
                return formatData;
            }
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CC0015", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }
    async getRenewalLeadDetails(productType: string, itms_ticket_id: number) {
        try {
            let formatData: IWhatsappB2BCommHelperData = {};
            if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                const condition = { itms_ticket_id: itms_ticket_id };
                const allData: IHealthLeadDoc[] = await this.healthLeadRepository.find(condition);
                const data = allData[0];
                if (!data) {
                    const reqdata = await this.getDetailsFromItms(itms_ticket_id, productType);
                    return reqdata;
                }
                formatData = {
                    itms_ticket_id: data.itms_ticket_id,
                    visit_id: data.visit_id,
                    customer_name: data.proposer_details?.full_name,
                    mobile_number: String(data.proposer_details?.mobile),
                    policy_end_date: String(moment(data.previous_policy_details?.policy_end_date).format("YYYY-MM-DD")),
                    policy_number: String(data.previous_policy_details?.policy_number),
                };
            } else if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                const condition = { itms_ticket_id: itms_ticket_id };
                const allData: IMotorLeadDoc[] = await this.motorLeadRepository.find(condition);
                const data = allData[0];
                if (!data) {
                    const reqdata = await this.getDetailsFromItms(itms_ticket_id, productType);
                    return reqdata;
                }

                formatData = {
                    itms_ticket_id: data.itms_ticket_id,
                    visit_id: data.lmw_mongo_id,
                    customer_name: data.customer_name,
                    mobile_number: String(data.mobile_number),
                    policy_end_date: String(moment(data.pyp_end_date).format("YYYY-MM-DD")),
                    registration_number: data.registration_number,
                };
            }
            return formatData;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CC0016", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async findVisitIdOnRenewalService(itms_ticket_id: number, product_type: string) {
        try {
            if (product_type === Constants.PRODUCT_TYPE_MAPPING.motor) {
                const condition = { itms_ticket_id: itms_ticket_id };
                const data: any = await this.motorLeadRepository.findOne(condition);
                if (!data) {
                    return null;
                }
                const visit_id = data?.lmw_mongo_id;
                return visit_id;
            }
            return null;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2CC00012",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async prepareSheetData(
        reqData: WhatsappB2BCommunicationHeadersDto,
        sheetData: any,
        file: Express.Multer.File,
        productType: string,
    ) {
        try {
            const insertArray: IWhatsappB2BCommunicationData[] = [];
            const rows = sheetData.slice(0);
            const columnConstantPath = this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_SHEET_COLUMNS;

            const [uploaded_by, docId] = await Promise.all([
                this.authorizationMiddleware.getJWTUserDetails(reqData.authorization),
                documentServiceUpload(file),
            ]);

            if (!uploaded_by) {
                throw ResponseFormatter.getFormattedError("WB2CC00044", "User Authorisation Failed");
            }

            for (const item of rows) {
                try {
                    const itmsTicketId = item[`${columnConstantPath.ITMS_TICKET_ID}`];
                    const renewalLink = item[`${columnConstantPath.PAYMENT_LINK}`] || "";
                    if (!itmsTicketId) {
                        continue;
                    }

                    const leadData = await this.getDetailsFromItms(itmsTicketId, productType);

                    const mobileNumber = item[`${columnConstantPath.MOBILE}`] || leadData?.mobile_number || "";
                    const customerName = leadData.customer_name || "";
                    const visitId = await this.findVisitIdOnRenewalService(itmsTicketId, productType);
                    const policyEndDate = leadData.policy_end_date || String(moment().format("YYYY-MM-DD"));
                    const registrationNumber = leadData.registration_number || "";
                    const policyNumber = leadData.policy_number || "";
                    const prepareData: IWhatsappB2BCommunicationData = {
                        itms_ticket_id: item[`${columnConstantPath.ITMS_TICKET_ID}`] || "",
                        product_type: productType,
                        whatsapp_template_name: item[`${columnConstantPath.WHATSAPP_TEMPLATE_NAME}`] || "",
                        advisor_email: item[`${columnConstantPath.ADVISOR_EMAIL}`].trim().toLowerCase() || "",
                        user_type: item[`${columnConstantPath.USER_TYPE}`].trim().toLowerCase() || "",
                        mobile: mobileNumber,
                        doc_id: docId,
                        uploaded_by,
                        customer_name: customerName,
                        visit_id: visitId,
                        is_active: 1,
                        policy_end_date: policyEndDate,
                        policy_number: policyNumber,
                        status: this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.NEW,
                        renewal_link: renewalLink,
                    };
                    if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                        prepareData.registration_number = registrationNumber;
                    }
                    if (!visitId) {
                        prepareData.status =
                            this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.DETAILS_NOT_FOUND;
                        prepareData.failed_reason = MessageConstants.LEAD_NOT_PUSHED_TO_LMW;
                    }
                    if (Object.keys(leadData).length === 0) {
                        prepareData.status =
                            this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.DETAILS_NOT_FOUND;
                        prepareData.failed_reason = MessageConstants.ITMS_NOT_FOUND_RESPONSE;
                    }
                    if (renewalLink === "") {
                        prepareData.status =
                            this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.DETAILS_NOT_FOUND;
                        prepareData.failed_reason = MessageConstants.RENEWAL_LINK_MISSING;
                    }
                    if (mobileNumber === "") {
                        prepareData.status =
                            this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.DETAILS_NOT_FOUND;
                        prepareData.failed_reason = MessageConstants.PI_INFO_MISSING;
                    }

                    insertArray.push(prepareData);
                } catch (err) {
                    this.logger.error("Communication ~ create ~ err:", err);
                    continue;
                }
            }
            // set all previous same ids to inactive
            const ids = [...new Set(insertArray.map((ent) => ent.itms_ticket_id))];
            await this.whatsappB2BCommunicationRepository.updateManyCondition(
                { itms_ticket_id: { $in: ids } },
                { is_active: 0 },
            );
            return insertArray;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2CC0009",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async processWhatsAppB2BCommunication(query: WhatsappB2BCommunicationQueryDto, productType: string) {
        try {
            const data = await this.fetchCommunicationData(query, productType);
            const bookedLeads = await this.updateLMWBookingStatus(data, productType);
            const filteredData = data.filter(
                (item: IWhatsappB2BCommunicationData) => !bookedLeads.includes(item.visit_id),
            );
            await this.updateRetryandStatusForNewCycle(filteredData, query);
            await this.updateStatusToInProcess(filteredData);
            const dataTriggered = [];
            for (const ent of filteredData) {
                try {
                    if (!bookedLeads.includes(ent.visit_id)) {
                        dataTriggered.push(ent.itms_ticket_id);
                        await this.prepareAndSendWhatsappReminders(ent, query);
                        if (!ent?.advisor_assigned_response) {
                            await this.assignAdvisorforCommunicationLead(ent);
                        }
                    }
                } catch (e) {
                    await this.whatsappB2BCommunicationRepository.update(ent._id, { status: 0 });
                    continue;
                }
            }
            return Promise.resolve({ dataTriggered });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2CC00010",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async fetchCommunicationData(query: WhatsappB2BCommunicationQueryDto, productType: string) {
        try {
            const limit = query?.limit || this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_SHEET_LIMIT;
            const options: any = {};
            const currDate = moment(query?.push_date) || moment();
            const T_30_date = String(currDate.clone().add(30, "days").format("YYYY-MM-DD"));
            const T_15_date = String(currDate.clone().add(15, "days").format("YYYY-MM-DD"));
            const T_7_date = String(currDate.clone().add(7, "days").format("YYYY-MM-DD"));
            const T_1_date = String(currDate.clone().add(1, "days").format("YYYY-MM-DD"));
            const T_0_date = query?.push_date || String(currDate.format("YYYY-MM-DD"));

            const condition1: any = {
                status: {
                    $nin: [
                        this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.IN_PROCESS,
                        this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.DETAILS_NOT_FOUND,
                        this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.BOOKED,
                    ],
                },
                is_active: 1,
                product_type: productType,
                policy_end_date: {
                    $in: [T_30_date, T_15_date, T_7_date, T_1_date, T_0_date],
                },
                $or: [
                    {
                        $and: [
                            { last_sent_date: { $exists: false } },
                            { retry: { $lte: this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_RETRY_COUNT } },
                        ],
                    },
                    {
                        $and: [
                            { status: this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.FAILED },
                            { retry: { $lte: this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_RETRY_COUNT } },
                            { last_sent_date: { $eq: T_0_date } },
                        ],
                    },
                    {
                        $and: [{ last_sent_date: { $exists: true } }, { last_sent_date: { $ne: T_0_date } }],
                    },
                ],
            };

            options.limit = limit;
            const data = await this.whatsappB2BCommunicationRepository.find(condition1, {}, options);
            return data;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2CC000112340",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async updateLMWBookingStatus(data: IWhatsappB2BCommunicationData[], productType: string) {
        try {
            const apiResponse: ILooseObject = await this.lmwApiService.getLMWBookingStatus(data, productType);
            if (apiResponse.status !== 200) {
                return [];
            }
            const condition = { visit_id: { $in: apiResponse.data } };
            await this.whatsappB2BCommunicationRepository.updateManyCondition(condition, {
                is_active: 0,
                status: this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.BOOKED,
            });
            return apiResponse.data;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CCC00015", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async updateStatusToInProcess(data: IWhatsappB2BCommunicationData[]) {
        try {
            const ids = data.map((item: IWhatsappB2BCommunicationData) => item._id);

            if (ids.length === 0) {
                return {};
            }
            const updates = {
                status: this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.IN_PROCESS,
                $inc: { retry: 1 },
            };
            const result = await this.whatsappB2BCommunicationRepository.updateMany(ids, updates);
            return result;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CCC00011", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async updateRetryandStatusForNewCycle(
        data: IWhatsappB2BCommunicationData[],
        query: WhatsappB2BCommunicationQueryDto,
    ) {
        try {
            const ids = data.map((item: IWhatsappB2BCommunicationData) => item._id);

            if (ids.length === 0) {
                return {};
            }
            const today = moment(query?.push_date).format("YYYY-MM-DD") || moment().format("YYYY-MM-DD");
            const condition = {
                _id: { $in: ids },
                $and: [{ last_sent_date: { $exists: true } }, { last_sent_date: { $ne: today } }],
            };
            const updates = { status: this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_STATUS_CODE.NEW, retry: 0 };
            const result = await this.whatsappB2BCommunicationRepository.updateManyCondition(condition, updates);
            return result;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CCC00012", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async createRenewalLink(data: IWhatsappB2BCommunicationData) {
        try {
            const renewalLink = data.renewal_link;
            // const shortenedLink = await this.itmsUtilsService.getShortendUrl(data._id, renewalLink);
            const shortendTrackingData = await this.utmTrackerService.generateUtmLink(
                renewalLink,
                data.visit_id,
                data.itms_ticket_id,
                Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_whatsapp_cx_blast,
                Constants.UTM_PARAM_CONFIG.utm_source.whatsapp,
                Constants.UTM_PARAM_CONFIG.utm_medium.message,
            );
            const shortenedLink = shortendTrackingData.shortnedUrl;
            return Promise.resolve(shortenedLink);
        } catch (err) {
            console.log(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2CCC00018",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async prepareAndSendWhatsappReminders(
        data: IWhatsappB2BCommunicationData,
        query: WhatsappB2BCommunicationQueryDto,
    ) {
        try {
            if (data.product_type === Constants.PRODUCT_TYPE_MAPPING.motor) {
                const renewalLink = await this.createRenewalLink(data);
                const reqBody = {
                    channel_id: this.constantBasePath.WHATSAPP_GIRNARCARE_COMMUNICATION_CHANNEL_ID,
                    phone_number: "91" + data.mobile,
                    contact_details: {
                        lead_id: data.visit_id,
                        tags: [data.user_type],
                        full_name: data.policy_number,
                    },
                    template: {
                        namespace: this.constantBasePath.WHATSAPP_B2B_TEMPLATE_NAMESPACE,
                        name: data.whatsapp_template_name,
                        language: {
                            policy: "deterministic",
                            code: "en",
                        },
                        components: [
                            {
                                type: "body",
                                parameters: [
                                    {
                                        type: "text",
                                        text: data.registration_number,
                                    },
                                    {
                                        type: "text",
                                        text: data.policy_end_date,
                                    },
                                    {
                                        type: "text",
                                        text: renewalLink,
                                    },
                                ],
                            },
                        ],
                    },
                };
                await this.sendWhatsAppB2BCommunicationReminders(data, query, reqBody);
            }
        } catch (e) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("WB2CCC000112", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async sendSlackNotification(data: IWhatsappB2BCommunicationData, reason: string) {
        try {
            const notifyData = {
                type: Constants.SLACK_NOTIFY_TYPE.WHATSAPP_B2B_COMMUNICATION_FAILED,
                product_type: data.product_type,
                itms_ticket_id: data.itms_ticket_id,
                reason,
            };
            this.slackNotify.sendSlackNotification(notifyData);
        } catch (e) {
            this.logger.error("WhatsAppB2BCommunicationService ~ sendSlackNotification ~ e:", e);
        }
    }

    async sendWhatsAppB2BCommunicationReminders(
        data: IWhatsappB2BCommunicationData,
        query: WhatsappB2BCommunicationQueryDto,
        reqBody: any,
    ) {
        const todayDate = moment(query?.push_date).format("YYYY-MM-DD") || moment().format("YYYY-MM-DD");
        const communicationSentType = `T-${moment(data.policy_end_date).diff(todayDate, "days")}`;
        try {
            const thirdPartyRequest: ThirdPartyPostDto = {
                apiName: this.constantBasePath.WHATSAPP_COMMUNICATION_GIRNARCARE.SERVICE.SEND_WHATSAPP_MESSAGE.API_NAME,
                headers: this.constantBasePath.WHATSAPP_COMMUNICATION_GIRNARCARE.HEADERS,
                url:
                    this.constantBasePath.WHATSAPP_COMMUNICATION_GIRNARCARE.BASE_URL +
                    this.constantBasePath.WHATSAPP_COMMUNICATION_GIRNARCARE.SERVICE.SEND_WHATSAPP_MESSAGE.URL,
                body: reqBody,
                leadId: data?.itms_ticket_id?.toString() || data._id,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };
            const apiResponse = await this.thirdPartyUtility.post2(thirdPartyRequest);

            const status = apiResponse.status === "success" ? true : false;
            const updates = {
                $inc: { frequency_sent: 1 },
                $set: { last_sent_date: todayDate, status: Number(status) },
                $push: {
                    previously_communication_sent_responses: `${moment().format("YYYY-MM-DD")}:${status}`,
                    communication_sent_type: communicationSentType,
                },
            };
            await this.whatsappB2BCommunicationRepository.update(data._id, updates);
            if (!status && data.retry >= this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_RETRY_COUNT) {
                this.sendSlackNotification(data, apiResponse?.error?.message);
            }
            return apiResponse;
        } catch (err) {
            const updates = {
                $set: { status: 0, last_sent_date: todayDate, failed_reason: err?.response?.error?.message?.message },
                $push: {
                    previously_communication_sent_responses: `${moment().format("YYYY-MM-DD")}:false`,
                    communication_sent_type: communicationSentType,
                },
            };
            await this.whatsappB2BCommunicationRepository.update(data._id, updates);
            if (data.retry >= this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_RETRY_COUNT) {
                this.sendSlackNotification(data, err?.response?.error?.message?.message);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2CCC00013",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async assignAdvisorforCommunicationLead(data: IWhatsappB2BCommunicationData) {
        try {
            const reqBody = {
                phone_number: "91" + data.mobile,
                team_member_email: data.advisor_email,
                integration_id: this.constantBasePath.WHATSAPP_GIRNARCARE_COMMUNICATION_CHANNEL_ID,
            };
            const thirdPartyRequest: ThirdPartyPostDto = {
                apiName:
                    this.constantBasePath.WHATSAPP_COMMUNICATION_GIRNARCARE.SERVICE.ASSIGN_CONTACT_TO_TEAM_MEMBER
                        .API_NAME,
                headers: this.constantBasePath.WHATSAPP_COMMUNICATION_GIRNARCARE.HEADERS,
                url:
                    this.constantBasePath.WHATSAPP_COMMUNICATION_GIRNARCARE.BASE_URL +
                    this.constantBasePath.WHATSAPP_COMMUNICATION_GIRNARCARE.SERVICE.ASSIGN_CONTACT_TO_TEAM_MEMBER.URL,
                body: reqBody,
                leadId: data?.itms_ticket_id?.toString(),
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };

            const apiResponse = await this.thirdPartyUtility.post2(thirdPartyRequest);
            const updates = {
                advisor_assigned_response: apiResponse.success,
                last_sent_date: moment().format("YYYY-MM-DD"),
            };
            await this.whatsappB2BCommunicationRepository.update(data._id, updates);

            return apiResponse;
        } catch (err) {
            const updates = {
                $set: {
                    status: 0,
                    last_sent_date: moment().format("YYYY-MM-DD"),
                    failed_reason: err?.response?.message,
                },
            };
            await this.whatsappB2BCommunicationRepository.update(data._id, updates);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            if (data.retry >= this.constantBasePath.WHATSAPP_B2B_COMMUNICATION_RETRY_COUNT) {
                this.sendSlackNotification(data, err?.response?.message);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "WB2CCC00012",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(err),
                ),
            );
        }
    }
}
