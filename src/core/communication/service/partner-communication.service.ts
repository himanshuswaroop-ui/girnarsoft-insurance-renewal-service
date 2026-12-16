import moment = require("moment-timezone");
import mongoose from "mongoose";
import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { Logger } from "winston";
import {
    LeadCommunicationParamsDto,
    PartnerCommunicationTrackDto,
    PartnerCommunicationTrackQueryDto,
} from "../dto/communication.dto";
import {
    InitPartnerDataQueryDto,
    PartnerBaseCommReqDto,
    PrepPartnerDataQueryDto,
    SendPartnerDataQueryDto,
} from "../dto/partner-communication.dto";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { PartnerEmailRepository } from "../repositories/partner.email.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { Constants } from "src/config/constants/constants";
import { ChannelPartnerAPIService } from "src/core/common/services/channelPartnerAPI.service";
import { PartnerEmailDocument } from "../schema/partner.email.schema";
import { find } from "lodash";
import { MotorLeadDocument } from "src/core/motorLead/schema/motorLead.schema";
import { HealthLeadDocument } from "src/core/healthLead/schema/healthLead.schema";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { IEmailCommunicationInterface } from "src/core/common/interfaces/ICommunication";
import { PartnerBaseCsvDataObj } from "../interfaces/partnerCommunication.interface";
import { ArrayUtility } from "src/lib/arrayUtility.lib";
import { EncryptionService } from "src/core/common/services/encryption.service";

@Injectable()
export class PartnerCommunicationService {
    // This service is used for partner email communication for renewal base during a whole month on certain intervals
    constructor(
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly partnerEmailRepository: PartnerEmailRepository,
        private readonly channelPartnerAPIService: ChannelPartnerAPIService,
        private readonly documentService: DocumentAPIService,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly communicationAPIService: CommunicationAPIService,
        private readonly motorLmwApiService: MotorLmwApiService,
        private readonly encryptionService: EncryptionService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async initPartnerData(params: LeadCommunicationParamsDto, query: InitPartnerDataQueryDto) {
        try {
            this.logger.debug("PartnerCommunicationService ~ initPartnerData ");
            const { startDate, endDate } = await this.prepareStartAndEndDate(query);
            const dealerArray = await this.getDealerArrayByProductType(params.productType, startDate, endDate, query);
            await this.createCommunicationEntries(dealerArray, query, params, startDate, endDate);
            return Promise.resolve({ status: 200, message: "Partner communication data initiated." });
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ initPartnerData ~ err:", err);
            const detail = JSON.stringify(err) === "{}" ? JSON.stringify(err.message) : JSON.stringify(err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(detail)),
            );
        }
    }

    async prepareDealerCommData(params: LeadCommunicationParamsDto, query: PrepPartnerDataQueryDto) {
        try {
            const limit = query?.limit > 0 ? query.limit : Constants.PARTNER_COMMUNICATION_CONFIG.RECORDS_LIMIT;
            const condition = {
                product_type: params.productType,
                // frequency: query.frequency,
                stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.INITIATED,
            };
            const recordsToProcess = await this.partnerEmailRepository.findDocuments(condition, { limit });
            if (!recordsToProcess.length) {
                return Promise.resolve({ status: 200, message: "No records to Process" });
            }
            for (const partnerDoc of recordsToProcess) {
                try {
                    const [partnerInfo, partnerCommData] = await Promise.all([
                        this.getPartnerInfo(partnerDoc.dealer_id),
                        this.getPartnerCommData(partnerDoc),
                    ]);
                    // prepare and upload csv
                    const fileName = `${partnerDoc.product_type}_${partnerDoc.frequency}_${partnerDoc.dealer_id}_base.xlsx`;

                    const attachmentUrl = await this.prepareFileAndUploadToDocService(
                        fileName,
                        partnerCommData.csvData,
                        partnerDoc._id,
                    );
                    await this.updateCommunicationDataInDb(
                        partnerDoc,
                        partnerInfo,
                        attachmentUrl,
                        partnerCommData.updatedCountObj,
                    );
                } catch (partnerDocProcessErr) {
                    this.logger.error(
                        "PartnerCommunicationService ~ prepareDealerCommData ~ partnerDocProcessErr:",
                        partnerDocProcessErr,
                    );
                    await this.updateDocAsFailed(partnerDoc, JSON.stringify(partnerDocProcessErr));
                    continue;
                }
            }
            return Promise.resolve({ status: 200, message: "Partner communication data initiated." });
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ initPartnerData ~ err:", err);
            const detail = JSON.stringify(err) === "{}" ? JSON.stringify(err.message) : JSON.stringify(err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(detail)),
            );
        }
    }

    async sendPartnerCommunicationEvent(params: LeadCommunicationParamsDto, query: SendPartnerDataQueryDto) {
        try {
            const limit = query?.limit > 0 ? query.limit : Constants.PARTNER_COMMUNICATION_CONFIG.RECORDS_LIMIT;
            const condition: any = {
                product_type: params.productType,
                stage: {
                    $nin: [
                        Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.INITIATED,
                        Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.FAILED,
                    ],
                },
                attempts: { $lt: 5 },
            };
            if (query.trigger === "first") {
                condition.firstTrigger = { $lte: moment().format("YYYY-MM-DD") };
                condition.firstTrigged = false;
            } else if (query.trigger === "second") {
                condition.secondTrigger = { $lte: moment().format("YYYY-MM-DD") };
                condition.secondTrigged = false;
            } else {
                return Promise.resolve({ status: 200, message: "No records to Process" });
            }
            const recordsToProcess = await this.partnerEmailRepository.findDocuments(condition, { limit });
            if (!recordsToProcess.length) {
                return Promise.resolve({ status: 200, message: "No records to Process" });
            }

            const successMailSent = [];
            const errorMailSent = [];

            for (const partnerDoc of recordsToProcess) {
                try {
                    await this.sendPartnerEmail(partnerDoc);
                    successMailSent.push(partnerDoc._id);
                } catch (err) {
                    errorMailSent.push(partnerDoc._id);
                    continue;
                }
            }
            if (successMailSent.length) {
                await this.updateSuccessEmail(successMailSent, query.trigger);
            }
            if (errorMailSent.length) {
                await this.updateFailEmail(successMailSent);
            }
            return Promise.resolve({ status: 200, message: "Partner Communication event triggered" });
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ sendPartnerCommunicationEvent ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendPartnerRenewalBaseCommunication(productType: string, reqBody: PartnerBaseCommReqDto) {
        try {
            console.log("PartnerCommunicationService ~ sendPartnerRenewalBaseCommunication ~ reqBody:", reqBody);

            const [partnerInfo, baseLeadsData] = await Promise.all([
                this.getPartnerInfo(reqBody.dealer_id),
                this.getPartnerBaseLeads(productType, reqBody),
            ]);

            const includeCustomerContact = reqBody?.partner_email
                ? reqBody.partner_email.trim().toLowerCase() === partnerInfo.email.trim().toLowerCase()
                : true;

            const lmwMongoIds = baseLeadsData.map((lead) => lead.lmw_mongo_id);

            const bookedLeads = await this.motorLmwApiService.getBookedLeads(
                Constants.MODULE_NAMES.COMMUNICATION,
                lmwMongoIds,
                reqBody.dealer_id.toString(),
            );

            const { csvData, counts } = this.getBaseCsvAndCountData(
                bookedLeads,
                baseLeadsData,
                reqBody,
                includeCustomerContact,
            );

            const fileName = `voice_${productType}_${reqBody.dealer_id}_base.xlsx`;
            const attachmentUrl = await this.prepareFileAndUploadToDocService(
                fileName,
                csvData,
                reqBody.dealer_id.toString(),
            );

            const configCondition = {
                config_name: Constants.COMMUNICATION_CONFIG_NAME.VOICEBOT_RENEWAL_BASE,
                product_type: productType,
                status: 1,
            };
            if (reqBody.mail_type === "voicebot_bitly_mail") {
                configCondition.config_name = Constants.COMMUNICATION_CONFIG_NAME.PARTNER_RN_VB_MONTHLY_INS;
            } else if (reqBody.mail_type === "voicebot_rn_mail") {
                configCondition.config_name = Constants.COMMUNICATION_CONFIG_NAME.PARTNER_RN_VB_MONTHLY_INS;
            } else if (reqBody.mail_type === "ulms_partner_base") {
                configCondition.config_name = Constants.COMMUNICATION_CONFIG_NAME.ULMS_PARTNER_BASE;
            } else if (reqBody.mail_type === "ulms_partner_rn_bitly") {
                configCondition.config_name = Constants.COMMUNICATION_CONFIG_NAME.ULMS_PARTNER_RN_BITLY;
            }

            const templateConfig: any = await this.communicationConfigRepository.findOne(configCondition);
            if (!templateConfig) {
                throw ResponseFormatter.getFormattedError("PCS019", MessageConstants.NO_CONFIG_FOUND);
            }

            const entryObj = await this.createPartnerEmailEntry(
                productType,
                reqBody,
                attachmentUrl,
                counts,
                partnerInfo,
            );

            const partnerEmail = reqBody?.partner_email || partnerInfo.email;
            const subjectObj = this.prepareCommSubjectObj(entryObj, templateConfig);
            const emailDataObj = this.prepareCommDataObj(entryObj, templateConfig);

            const emailCommData: IEmailCommunicationInterface = {
                template_name: templateConfig.config_value.template_name,
                template_variable: JSON.stringify(emailDataObj),
                to: JSON.stringify({
                    // ["poorti.shrivastava@insurancedekho.com"]: partnerInfo.name,
                    [partnerEmail]: partnerInfo.name,
                }),
                reference_type: productType,
                reference_id: reqBody.dealer_id.toString(),
            };
            if (!ValidationUtility.isEmpty(subjectObj)) {
                emailCommData.subject_variable = JSON.stringify(subjectObj);
            }
            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                { data: emailCommData },
                String(reqBody.dealer_id),
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                await this.partnerEmailRepository.findByIdAndUpdate(entryObj._id, {
                    stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.COMPLETED,
                });
                return Promise.resolve({ status: 200, message: "Partner Email sent successfully." });
            }
            await this.partnerEmailRepository.findByIdAndUpdate(entryObj._id, {
                stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.FAILED,
            });
            throw ResponseFormatter.getFormattedError(
                "PCS018",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ sendPartnerRenewalBaseCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS015", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async createPartnerEmailEntry(
        productType: string,
        reqBody: PartnerBaseCommReqDto,
        attachmentUrl: string,
        counts: Record<string, number>,
        partnerInfo: Record<string, string>,
    ) {
        try {
            const dataObj = {
                dealer_id: reqBody.dealer_id,
                partner_name: partnerInfo.name,
                partner_email: partnerInfo.email,
                stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.PROCESSING,
                product_type: productType,
                startDate: reqBody.start_date,
                endDate: reqBody.end_date,
                frequency: reqBody.mail_type,
                timeRange: moment(reqBody.end_date).month(),
                comp_policy_count: 0,
                od_policy_count: 0,
                tp_policy_count: 0,
                health_policy_count: 0,
                attachment_link: attachmentUrl,
                attempts: 0,
                firstTrigger: moment().format("YYYY-MM-DD"),
                secondTrigger: moment().format("YYYY-MM-DD"),
                firstTrigged: true,
                secondTrigged: true,
                additionalObj: counts,
                gcd_code: partnerInfo.gcd_code,
            };
            const insertResp = await this.partnerEmailRepository.insertOneDoc(dataObj);

            return Promise.resolve(insertResp);
        } catch (err) {
            this.logger.error(" PartnerCommunicationService ~ createPartnerEmailEntry ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS019", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private getBaseCsvAndCountData(
        bookedLeads: string[],
        baseLeadsData: any[],
        reqData: PartnerBaseCommReqDto,
        includeCustomerContact = true,
    ) {
        const counts = {
            fw_comp: 0, // Car with comprehensive policy
            tw_od: 0, // Bike with own damage policy
            tw_comp: 0, // Bike with comprehensive policy
            booked_count: bookedLeads.length,
        };
        const csvHeaderObj: PartnerBaseCsvDataObj = {
            customerName: "Customer Name",
            vehicleType: "Vehicle Type",
            policyType: "Policy Type",
            regNo: "Registration No",
            mmv: "MMV Info",
            polStartDate: "Policy Start Date",
            polEndDate: "Policy End Date",
            isRenewed: "Renewed Status",
        };

        // Include customerContact field only if emails match (or if no email provided)
        if (includeCustomerContact) {
            csvHeaderObj.customerContact = "Customer Contact No";
        }
        if (reqData.mail_type === "voicebot_bitly_mail") {
            csvHeaderObj.bitlyUrl = "Renewal Payment Link";
            csvHeaderObj.rnLink = "Renewal Notice Link";
        } else if (reqData.mail_type === "voicebot_rn_mail") {
            csvHeaderObj.rnLink = "Renewal Notice Link";
        } else if (reqData.mail_type == "ulms_partner_rn_bitly") {
            csvHeaderObj.rnLink = "Renewal Notice Link";
            csvHeaderObj.bitlyUrl = "Renewal Payment Link";
        }
        const csvData = [csvHeaderObj];
        for (const lead of baseLeadsData) {
            const { vehicle_category, prev_policy_type } = lead;
            if (
                vehicle_category === "car" &&
                (prev_policy_type === "comprehensive" || prev_policy_type === "Comprehensive Policy")
            ) {
                counts.fw_comp++;
            } else if (vehicle_category === "bike" && prev_policy_type === "own_damage") {
                counts.tw_od++;
            } else if (vehicle_category === "bike" && prev_policy_type === "comprehensive") {
                counts.tw_comp++;
            }
            const dataObj: PartnerBaseCsvDataObj = {
                customerName: lead.customer_name,
                vehicleType: lead.vehicle_category,
                policyType: lead.prev_policy_type,
                regNo: lead.registration_number,
                mmv: lead.make_model_name,
                polStartDate: lead.pyp_start_date,
                polEndDate: lead.pyp_end_date,
                isRenewed: bookedLeads.includes(lead.lmw_mongo_id) ? "Yes" : "No",
            };
            if (includeCustomerContact) {
                dataObj.customerContact = lead.mobile_number_decrypted;
            }
            const fileName = lead.renewal_doc_url ? lead.renewal_doc_url.split("/").pop() : "";
            if (reqData.mail_type === "voicebot_bitly_mail") {
                dataObj.bitlyUrl = lead.bitly_url ? lead.bitly_url : lead.insurerOfflineLink;
                dataObj.rnLink = fileName ? `${Constants.RN_DOWNLOAD_LINK}${fileName}` : "";
            } else if (reqData.mail_type === "voicebot_rn_mail") {
                dataObj.rnLink = fileName ? `${Constants.RN_DOWNLOAD_LINK}${fileName}` : "";
            } else if (reqData.mail_type == "ulms_partner_rn_bitly") {
                dataObj.bitlyUrl = lead.bitly_url ? lead.bitly_url : lead.insurerOfflineLink;
                dataObj.rnLink = fileName ? `${Constants.RN_DOWNLOAD_LINK}${fileName}` : "";
            }
            csvData.push(dataObj);
        }
        return { csvData, counts };
    }

    private async updateSuccessEmail(ids: string[], trigger: string) {
        const setCondition: any = {
            stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.COMPLETED,
        };
        if (trigger === "first") {
            setCondition.firstTrigged = true;
        } else if (trigger === "second") {
            setCondition.secondTrigged = true;
            setCondition.stage = Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.COMPLETED;
        }
        await this.partnerEmailRepository.updateMany(
            {
                _id: { $in: ids },
            },
            {
                $set: setCondition,
                $inc: { attempts: 1 },
                $push: { successSentTime: moment().format("YYYY-MM-DD hh:mm:ss") },
            },
        );
    }

    private async updateFailEmail(ids: string[]) {
        await this.partnerEmailRepository.updateMany(
            {
                _id: { $in: ids },
            },
            {
                $inc: { attempts: 1 },
                $push: { failSentTime: moment().format("YYYY-MM-DD hh:mm:ss") },
            },
        );
    }

    async trackCommuncation(params: PartnerCommunicationTrackDto, query: PartnerCommunicationTrackQueryDto) {
        try {
            const updateData = {
                $push: {
                    [query.sheetDownload ? "sheetClicks" : "eventClicks"]: moment().format("YYYY-MM-DD hh:mm:ss"),
                },
            };
            const updatedResponse = await this.partnerEmailRepository.findByIdAndUpdate(
                mongoose.Types.ObjectId(params.id),
                updateData,
            );
            console.log(updatedResponse);
            const returnRedirectUrl = query.sheetDownload ? updatedResponse.attachment_link : Constants.POS_RENEWAL_URL;
            return Promise.resolve({ url: returnRedirectUrl });
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ trackCommuncation ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS014", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async sendPartnerEmail(partnerDoc: PartnerEmailDocument) {
        try {
            const config_name =
                Constants.PARTNER_COMMUNICATION_CONFIG.TEMPLATE_CONFIG_NAME[partnerDoc.product_type][
                    partnerDoc.frequency
                ];
            const templateConfig: any = await this.communicationConfigRepository.findOne({
                config_name,
                product_type: partnerDoc.product_type,
            });
            const emailDataObj = this.prepareCommDataObj(partnerDoc, templateConfig);
            const subjectObj = this.prepareCommSubjectObj(partnerDoc, templateConfig);

            const emailCommData: IEmailCommunicationInterface = {
                template_name: templateConfig?.config_value.template_name,
                template_variable: JSON.stringify(emailDataObj),
                // subject_variable: JSON.stringify(subjectObj),
                to: JSON.stringify({
                    [partnerDoc.partner_email]: partnerDoc.partner_name,
                }),
                reference_type: partnerDoc.product_type,
                reference_id: partnerDoc._id.toString(),
            };
            if (!ValidationUtility.isEmpty(subjectObj)) {
                emailCommData.subject_variable = JSON.stringify(subjectObj);
            }
            const response = await this.communicationAPIService.sendEmailCommunication(
                Constants.MODULE_NAMES.COMMUNICATION,
                { data: emailCommData },
                String(partnerDoc.dealer_id),
            );

            if (response && response.statusCode === 200 && response.status === "T") {
                return Promise.resolve({ status: 200, message: "Partner Email sent successfully." });
            }
            throw ResponseFormatter.getFormattedError(
                "PCS004",
                MessageConstants.COMMUNICATION_SERVICE_ERROR,
                JSON.stringify(response),
            );
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ sendPartnerEmail ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareCommSubjectObj(partnerDoc: Partial<PartnerEmailDocument>, template: ICommunicationConfig) {
        const templateConfigMap = template?.config_value?.subject_variable_mapping;
        if (ValidationUtility.isEmpty(templateConfigMap)) {
            return "";
        }
        const subjectObj = {};
        for (const key in templateConfigMap) {
            if (key === "MonthName") {
                subjectObj[key] = moment.months()[partnerDoc.timeRange];
                continue;
            } else if (key === "start_date") {
                subjectObj[key] = partnerDoc.startDate ? moment(partnerDoc.startDate).format("DD/MM/YYYY") : "";
            } else if (key === "end_date") {
                subjectObj[key] = partnerDoc.endDate ? moment(partnerDoc.endDate).format("DD/MM/YYYY") : "";
            } else if (Object.prototype.hasOwnProperty.call(templateConfigMap, key)) {
                const templateVal = templateConfigMap[key];
                subjectObj[key] = partnerDoc[templateVal] ?? "";
            }
        }
        return subjectObj;
    }

    private prepareCommDataObj(partnerDoc: Partial<PartnerEmailDocument>, template: ICommunicationConfig) {
        const dataObj = {};
        const templateConfigMap = template?.config_value?.template_variable_mapping;
        for (const key in templateConfigMap) {
            if (key === "month_name") {
                dataObj[key] = moment.months()[partnerDoc.timeRange];
                continue;
            } else if (key === "policy_count_text") {
                dataObj[key] = "";
                if (partnerDoc.comp_policy_count > 0) {
                    dataObj[key] = `${partnerDoc.comp_policy_count} Comprehensive`;
                }
                if (partnerDoc.od_policy_count > 0) {
                    dataObj[key] += `, ${partnerDoc.od_policy_count} Own Damage`;
                }
                if (partnerDoc.tp_policy_count > 0) {
                    dataObj[key] += `, ${partnerDoc.tp_policy_count} Third Party`;
                }
                const totalCount =
                    partnerDoc.comp_policy_count + partnerDoc.od_policy_count + partnerDoc.tp_policy_count;
                dataObj[key] += totalCount > 1 ? " policies" : " policy";
            } else if (key === "pos_link") {
                dataObj[key] =
                    Constants.ROUTES.PUBLIC_ROUTE +
                    `/communication/v1/${partnerDoc.product_type}/partner-track-comm/${partnerDoc._id}`;
            } else if (key === "excel_sheet_url") {
                dataObj[key] =
                    Constants.ROUTES.PUBLIC_ROUTE +
                    `/communication/v1/${partnerDoc.product_type}/partner-track-comm/${partnerDoc._id}?sheetDownload=true`;
            } else if (key === "start_date") {
                dataObj[key] = partnerDoc.startDate ? moment(partnerDoc.startDate).format("DD/MM/YYYY") : "";
            } else if (key === "end_date") {
                dataObj[key] = partnerDoc.endDate ? moment(partnerDoc.endDate).format("DD/MM/YYYY") : "";
            } else if (Object.prototype.hasOwnProperty.call(templateConfigMap, key)) {
                const templateVal = templateConfigMap[key];
                dataObj[key] = ArrayUtility.getNestedValueFromObject(partnerDoc, templateVal) ?? "";
            }
        }
        return dataObj;
    }

    private async updateCommunicationDataInDb(
        partnerDoc: PartnerEmailDocument,
        partnerInfo: { email: string; name: string; gcd_code: string },
        attachmentLink: string,
        partnerCommCountData: any,
    ) {
        try {
            const updateData = {
                partner_name: partnerInfo.name,
                partner_email: partnerInfo.email,
                gcd_code: partnerInfo.gcd_code,
                attachment_link: attachmentLink,
                comp_policy_count: partnerCommCountData.comp_policy_count,
                od_policy_count: partnerCommCountData.od_policy_count,
                tp_policy_count: partnerCommCountData.tp_policy_count,
                health_policy_count: partnerCommCountData.health_policy_count,
                stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.PROCESSING,
            };
            const updatedRes = await this.partnerEmailRepository.findByIdAndUpdate(partnerDoc._id, updateData);
            return Promise.resolve({ status: 200, message: "Data updated successfully." });
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ updateCommunicationDataInDb ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async updateDocAsFailed(partnerDoc: PartnerEmailDocument, errorMsg: string) {
        try {
            const updateData = {
                error: errorMsg,
                stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.FAILED,
            };
            const updatedRes = await this.partnerEmailRepository.findByIdAndUpdate(partnerDoc._id, updateData);
            return Promise.resolve({ status: 200, message: "Data updated successfully." });
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ updateDocAsFailed ~ err:", err);
            return Promise.resolve({ status: 500, message: "Data not updated successfully." });
        }
    }

    private async getPartnerInfo(dealer_id: number) {
        try {
            const partnerData = await this.channelPartnerAPIService.getDealerDetailsV3(
                Constants.MODULE_NAMES.COMMUNICATION,
                { dealer_id: String(dealer_id) },
            );
            // call decryption service to decrypt the email
            const decryptObj = await this.encryptionService.getDecrypt({ email: partnerData.email }, String(dealer_id));
            // update the email if decrypted
            if (decryptObj?.email) {
                partnerData.email = decryptObj.email;
            }
            if (!ValidationUtility.isEmpty(partnerData)) {
                return Promise.resolve({
                    email: partnerData.email,
                    name: partnerData.name,
                    gcd_code: partnerData.gcd_code,
                });
            }
            throw ResponseFormatter.getFormattedError("PCS007", MessageConstants.EMPTY_RESPONSE_DATA);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getPartnerCommData(
        partnerDoc: PartnerEmailDocument,
    ): Promise<{ updatedCountObj: Partial<PartnerEmailDocument>; csvData: any[] }> {
        try {
            const { product_type, startDate, endDate, dealer_id } = partnerDoc;
            const isMotorProduct = product_type === Constants.PRODUCT_TYPE_MAPPING.motor;

            const condition = this.buildCondition(isMotorProduct, startDate, endDate, dealer_id, undefined);
            const projection = this.getProjection(isMotorProduct);

            const [countData, leadsData] = await Promise.all([
                this.getCountData(isMotorProduct, condition),
                this.getLeadsData(isMotorProduct, condition, projection),
            ]);

            const updatedCountObj = this.buildCountObject(isMotorProduct, countData);
            const csvData = isMotorProduct
                ? await this.prepareCsvDataMotor(leadsData)
                : await this.prepareCsvDataHealth(leadsData);

            return { updatedCountObj, csvData };
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ getPartnerCommData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getPartnerBaseLeads(product_type: string, data: PartnerBaseCommReqDto) {
        try {
            const { dealer_id, start_date, end_date, reg_nos } = data;
            const isMotorProduct = product_type === Constants.PRODUCT_TYPE_MAPPING.motor;

            // Validate that at least one of date range or reg_nos is provided for motor products
            if (isMotorProduct) {
                const hasDateRange = start_date && end_date;
                const hasRegNos = reg_nos && reg_nos.length > 0;

                if (!hasDateRange && !hasRegNos) {
                    throw ResponseFormatter.getFormattedError(
                        "PCS020",
                        "Either start_date and end_date or reg_nos array must be provided for motor products",
                    );
                }
            }

            const condition = this.buildCondition(isMotorProduct, start_date, end_date, dealer_id, reg_nos);
            const projection = {
                customer_name: 1,
                mobile_number_decrypted: 1,
                vehicle_category: 1,
                prev_policy_type: 1,
                registration_number: 1,
                make_model_name: 1,
                pyp_start_date: 1,
                pyp_end_date: 1,
                lmw_mongo_id: 1,
                renewal_doc_url: 1,
                bitly_url: 1,
                insurerOfflineLink: 1,
                // Renewed Status
            };
            const leadsData = await this.getLeadsData(isMotorProduct, condition, projection);
            return leadsData;
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ getPartnerCommData ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS016", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareFileAndUploadToDocService(fileName: string, csvData: any[], uniq_identifier?: string) {
        try {
            const folderPath = Constants.DOWNLOAD_PATH;
            const options = {
                skipHeader: true,
            };
            const csvDataObj = {
                Table: csvData,
                Data: csvData,
            };
            await FileWriterUtilityService.generateCsv(csvDataObj, folderPath, fileName, options);
            const docUploadObj = {
                filePath: Constants.DOWNLOAD_PATH + fileName,
                fileName,
                fileExt: ".xlsx",
            };
            const documentId = await this.documentService.docServiceUpload(
                Constants.MODULE_NAMES.COMMUNICATION,
                docUploadObj,
                uniq_identifier,
            );
            const documentAccessToken = await this.documentService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.COMMUNICATION,
                documentId,
                uniq_identifier,
            );
            const attachmentUrl =
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                documentAccessToken;
            return attachmentUrl;
        } catch (err) {
            this.logger.error(" PartnerCommunicationService ~ prepareFileAndUploadToDocService ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS017", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private buildCondition(
        isMotorProduct: boolean,
        startDate: string,
        endDate: string,
        dealer_id: number,
        regNos?: string[],
    ): any {
        if (isMotorProduct) {
            const condition: any = { dealer_id };

            if (regNos && regNos.length > 0) {
                condition.registration_number = { $in: regNos };
            } else if (startDate && endDate) {
                condition.pyp_end_date = { $gte: startDate, $lte: endDate };
            }

            return condition;
        } else {
            return {
                "previous_policy_details.policy_end_date": { $gte: startDate, $lte: endDate },
                "creationData.dealer_id": dealer_id,
            };
        }
    }

    private getProjection(isMotorProduct: boolean): any {
        return isMotorProduct
            ? {
                  customer_name: 1,
                  registration_number: 1,
                  pyp_end_date: 1,
                  prev_premium: 1,
                  make_model_name: 1,
                  pyp_start_date: 1,
                  prev_idv: 1,
                  prev_ncb_percent: 1,
              }
            : {
                  "proposer_details.full_name": 1,
                  "previous_policy_details.policy_number": 1,
                  "previous_policy_details.policy_end_date": 1,
                  "previous_policy_details.total_amount": 1,
                  member_details: 1,
              };
    }

    private async getCountData(isMotorProduct: boolean, condition: any): Promise<any> {
        if (isMotorProduct) {
            const groupCondition = { _id: "$prev_policy_type", count: { $sum: 1 } };
            return this.motorLeadRepository.groupByCondition(condition, groupCondition);
        }
        return this.healthLeadRepository.countDocuments(condition);
    }

    private async getLeadsData(isMotorProduct: boolean, condition: any, projection: any): Promise<any[]> {
        return isMotorProduct
            ? this.motorLeadRepository.find(condition, projection)
            : this.healthLeadRepository.find(condition, projection);
    }

    private buildCountObject(isMotorProduct: boolean, countData: any): Partial<PartnerEmailDocument> {
        const countObj = {
            comp_policy_count: 0,
            od_policy_count: 0,
            tp_policy_count: 0,
            health_policy_count: 0,
        };

        if (isMotorProduct) {
            countObj.comp_policy_count =
                (find(countData, { _id: "comprehensive" })?.count ?? 0) +
                (find(countData, { _id: "Comprehensive Policy" })?.count ?? 0);
            countObj.od_policy_count = find(countData, { _id: "own_damage" })?.count ?? 0;
            countObj.tp_policy_count = find(countData, { _id: "third_party" })?.count ?? 0;
        } else {
            countObj.health_policy_count = countData;
        }

        return countObj;
    }

    private async prepareStartAndEndDate(query: InitPartnerDataQueryDto) {
        if (query.startDate && query.endDate) {
            return {
                startDate: query.startDate,
                endDate: query.endDate,
            };
        }

        const dateCalculators = {
            [Constants.PARTNER_COMMUNICATION_CONFIG.FREQUENCY.MONTHLY]: () => ({
                startDate: moment().add(2, "month").startOf("month").format("YYYY-MM-DD"),
                endDate: moment().add(2, "month").endOf("month").format("YYYY-MM-DD"),
            }),
            [Constants.PARTNER_COMMUNICATION_CONFIG.FREQUENCY.WEEKLY]: () => {
                const startDate = moment().day(8).format("YYYY-MM-DD");
                return {
                    startDate,
                    endDate: moment(startDate).add(6, "days").format("YYYY-MM-DD"),
                };
            },
        };

        // Get startDate and endDate based on communication type
        const dateCalculator = dateCalculators[query.frequency];
        if (!dateCalculator) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS010", MessageConstants.INVALID_COMMUNICATION_TYPE),
            );
        }

        return dateCalculator();
    }

    // Helper function to handle dealer array queries based on product type
    private async getDealerArrayByProductType(
        productType: string,
        startDate: string,
        endDate: string,
        query: InitPartnerDataQueryDto,
    ): Promise<any[]> {
        if (query?.dealerArray?.length) {
            return query.dealerArray;
        }
        const queryObj =
            productType === Constants.PRODUCT_TYPE_MAPPING.motor
                ? { pyp_end_date: { $gte: startDate, $lte: endDate } }
                : { "previous_policy_details.policy_end_date": { $gte: startDate, $lte: endDate } };

        return productType === Constants.PRODUCT_TYPE_MAPPING.motor
            ? this.motorLeadRepository.distinct("dealer_id", queryObj)
            : this.healthLeadRepository.distinct("creationData.dealer_id", queryObj);
    }

    private async createCommunicationEntries(
        dealerArray: string[],
        query: InitPartnerDataQueryDto,
        params: LeadCommunicationParamsDto,
        startDate: string,
        endDate: string,
    ) {
        try {
            const dataArray = [];

            let firstTrigger = "";
            let secondTrigger = "";
            if (query.frequency === Constants.PARTNER_COMMUNICATION_CONFIG.FREQUENCY.MONTHLY) {
                firstTrigger = moment(startDate).subtract(1, "month").format("YYYY-MM-DD"); // T-30
                secondTrigger = moment(startDate).subtract(10, "days").format("YYYY-MM-DD"); // T-10
            } else if (query.frequency === Constants.PARTNER_COMMUNICATION_CONFIG.FREQUENCY.WEEKLY) {
                firstTrigger = moment(startDate).format("YYYY-MM-DD"); // T
            }
            for (const dealer_id of dealerArray) {
                if (!ValidationUtility.isEmpty(dealer_id)) {
                    const dataObj = {
                        dealer_id,
                        partner_name: "",
                        partner_email: "",
                        stage: Constants.PARTNER_COMMUNICATION_CONFIG.STAGES.INITIATED,
                        product_type: params.productType,
                        startDate,
                        endDate,
                        frequency: query.frequency,
                        timeRange:
                            query.frequency === Constants.PARTNER_COMMUNICATION_CONFIG.FREQUENCY.MONTHLY
                                ? moment(endDate).month()
                                : moment(endDate).week(),
                        comp_policy_count: 0,
                        od_policy_count: 0,
                        tp_policy_count: 0,
                        health_policy_count: 0,
                        attachment_link: "",
                        attempts: 0,
                        firstTrigger,
                        secondTrigger,
                        firstTrigged: false,
                        secondTrigged: false,
                    };
                    dataArray.push(dataObj);
                }
            }
            await this.partnerEmailRepository.insertMany(dataArray);
            return Promise.resolve(true);
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ createCommunicationEntries ~ err:", err);
            const detail = JSON.stringify(err) === "{}" ? JSON.stringify(err.message) : JSON.stringify(err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS011", MessageConstants.INTERNAL_ERROR, JSON.stringify(detail)),
            );
        }
    }

    private async prepareCsvDataMotor(leadsData: MotorLeadDocument[]) {
        try {
            const csvData = [];

            const headers: any = {};
            headers.customerName = "Customer Name";
            headers.registrationNo = "Registration Number";
            headers.policyStartDate = "Policy Start Date";
            headers.policyEndDate = "Policy End Date";
            headers.lastYearPremium = "Last year Premium";
            headers.mmvInfo = "MMV Info";
            headers.prevIdv = "Prev IDV";
            headers.prevNcbPercent = "Last year NCB%";
            csvData.push(headers);

            for (const lead of leadsData) {
                const dataObj = {
                    customerName: lead.customer_name,
                    registrationNo: lead.registration_number,
                    policyStartDate: lead.pyp_start_date,
                    policyEndDate: lead.pyp_end_date,
                    lastYearPremium: lead.prev_premium,
                    mmvInfo: lead.make_model_name,
                    prevIdv: lead.prev_idv,
                    prevNcbPercent: lead.prev_ncb_percent,
                };
                csvData.push(dataObj);
            }

            return Promise.resolve(csvData);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS012", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareCsvDataHealth(leadsData: HealthLeadDocument[]) {
        try {
            const csvData = [];

            const headers: any = {};
            headers.customerName = "Customer Name";
            headers.policyNumber = "Policy Number";
            headers.policyEndDate = "Policy End Date";
            headers.lastYearPremium = "Last year Premium";
            headers.membersDetails = "Member List";
            csvData.push(headers);

            for (const lead of leadsData) {
                const membersList = Object.keys(lead.member_details).join(" - ");
                const dataObj = {
                    customerName: lead.proposer_details.full_name,
                    policyNumber: lead.previous_policy_details.policy_number,
                    policyEndDate: lead.previous_policy_details.policy_end_date,
                    lastYearPremium: lead.previous_policy_details.total_amount,
                    membersDetails: membersList,
                };
                csvData.push(dataObj);
            }

            return Promise.resolve(csvData);
        } catch (err) {
            this.logger.error("PartnerCommunicationService ~ prepareCsvDataHealth ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PCS013", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
