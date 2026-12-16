import { Injectable } from "@nestjs/common";
import { isEmail, isMobilePhone } from "class-validator";
import moment from "moment";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { BrokerageServiceAPIService } from "src/core/common/services/brokerageServiceAPI.service";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { ReportService } from "src/core/itms/services/report.service";
import { MotorLeadLMWService } from "src/core/motorLead/services/motorLeadLMW.service";
import { MotorLeadLMSService } from "src/core/motorLead/services/motorLeadLMS.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { B2CLostRenewalsRepository } from "../repositories/b2cLostRenewals.repository";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";
import { IB2CLostRenewals } from "../interfaces/b2cLostRenewals.interface";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "src/core/common/services/whatsAppCommunication.service";
import { AutoDbAPIService } from "src/core/common/services/autoDbServiceAPI.service";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { StringUtility } from "src/lib/stringUtility.lib";
import * as xlsx from "xlsx";
import MotorLmsApiService from "src/core/common/services/motorLmsApi.service";

type B2CLostFlags = {
    isSentToLms?: boolean;
    isCommSent?: boolean;
};

@Injectable()
export class B2CLostRenewalsService {
    constructor(
        private readonly configRepository: ConfigRepository,
        private readonly reportService: ReportService,
        private readonly motorLeadLMWService: MotorLeadLMWService,
        private readonly motorLmsApiService: MotorLmsApiService,
        private encryptionService: EncryptionService,
        private brokerageServiceAPIService: BrokerageServiceAPIService,
        private readonly b2CLostRenewalsRepository: B2CLostRenewalsRepository,
        private readonly utmTrackerService: UTMTrackerService,
        private readonly communicationApiService: CommunicationAPIService,
        private readonly whatsAppCommunicationService: WhatsAppCommunicationService,
        private readonly autoDbAPIService: AutoDbAPIService,
        private readonly motorLmwApiService: MotorLmwApiService,
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    public async uploadLostLeadFile(productType: string, flags?: B2CLostFlags, file?: Express.Multer.File) {
        try {
            if (!file) {
                return Promise.reject(ResponseFormatter.getFormattedError("BLRS014", "Excel file is required"));
            }

            // Parse Excel file and extract Request Id column
            const b2cLostTicketIds = await this.extractRequestIdsFromExcel(file);

            if (!b2cLostTicketIds || b2cLostTicketIds.length === 0) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("BLRS015", "No Request Id found in Excel file"),
                );
            }

            const insertArray = b2cLostTicketIds.map((ticketId) => ({
                itms_ticket_id: ticketId,
                lob: Constants.PRODUCT_TYPE_MAPPING.motor,
                status: Constants.B2C_LOST_RENEWALS_STATUS.DEFAULT,
                isSentToLms: Boolean(flags?.isSentToLms),
                isCommSent: Boolean(flags?.isCommSent),
                send_to_lms: 0,
            }));

            if (insertArray.length > 0) {
                await this.b2CLostRenewalsRepository.create(insertArray);
            }
            return Promise.resolve({
                status: 200,
                message: "File uploaded successfully. Records stored for processing.",
                totalRecords: b2cLostTicketIds.length,
                newRecords: insertArray.length,
                duplicateRecords: b2cLostTicketIds.length - insertArray.length,
            });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async prepareAndAddLostLead(productType: string, batchSize?: number) {
        try {
            let result: any;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                result = await this.prepareAndAddLostLeadForMotor(batchSize);
            }
            return result;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async processSingleLead(ticketId: number, itmsSelectQuery: string[]) {
        const result: any = {
            itms_ticket_id: ticketId,
            lob: Constants.PRODUCT_TYPE_MAPPING.motor,
            status: Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
        };
        try {
            const itmsDetails = await this.reportService.getItmsDetails(ticketId, itmsSelectQuery);
            if (!itmsDetails || itmsDetails?.error) {
                result.failed_reason = `${MessageConstants.B2C_LOST_RENEWALS.ITMS_DETAILS_NOT_FOUND} : ${itmsDetails?.error}`;
                return result;
            }

            const queryParams = {
                registration_number: itmsDetails?.registrationNo,
                source: Constants.source.B2C,
                sub_source: Constants.subSource.RENEWALS,
            };
            const rtoDetails = await this.autoDbAPIService.getRtoDetails(
                Constants.MODULE_NAMES.B2C_LOST_RENEWALS,
                ticketId.toString(),
                queryParams,
            );
            const prepareLmwData = await this.prepareDataForLmw(itmsDetails, rtoDetails);
            if (!prepareLmwData || prepareLmwData?.error) {
                result.failed_reason = `${MessageConstants.B2C_LOST_RENEWALS.ERROR_IN_PREPARING_LMW_DATA} : ${prepareLmwData?.error}`;
                result.registration_number = itmsDetails?.registrationNo;
                return result;
            }

            const leadIdDetails = await this.motorLmwApiService.pushLeadToLmw(prepareLmwData);
            if (!leadIdDetails || leadIdDetails?.error) {
                result.failed_reason = `${MessageConstants.B2C_LOST_RENEWALS.LEAD_NOT_SAVED_IN_LMW} : ${leadIdDetails?.error}`;
                result.registration_number = itmsDetails?.registrationNo;
                return result;
            }

            return {
                ...result,
                status: Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS,
                registration_number: itmsDetails?.registrationNo,
                pyp_end_date: moment(itmsDetails?.policyEndDate).format("YYYY-MM-DD"),
                itms_end_date: prepareLmwData?.itms_end_date,
                make_model_name: `${prepareLmwData?.central_make_name || ""} ${
                    prepareLmwData?.central_model_name || ""
                }`,
                utm_campaign: itmsDetails?.policyEndDate
                    ? `lost_b2c_motor_${moment(itmsDetails?.policyEndDate).year()}`
                    : "",
                customer_name: prepareLmwData?.customer_name,
                email: prepareLmwData?.customer_email_decrypted,
                mobile: prepareLmwData?.mobile_number_decrypted,
                lmw_mongo_id: leadIdDetails?.data?.lead_id,
                send_to_lms: 0,
            };
        } catch (err) {
            result.failed_reason = `Error: ${err.message}`;
            return result;
        }
    }

    public async prepareAndAddLostLeadForMotor(batchSize?: number) {
        try {
            // Get itmsSelectQuery from config
            const configFindCondition = {
                config_name: Constants.DB_CONFIG_KEYS.B2C_LOST_RENEWALS,
                productType: Constants.PRODUCT_TYPE_MAPPING.motor,
                status: 1,
            };
            const configData = await this.configRepository.find(configFindCondition);
            const itmsSelectQuery = configData?.[0]?.config_value?.itms_select_query;

            const processingBatchSize = batchSize || Constants.B2C_LOST_RENEWALS_PROCESSING_COUNT;
            let successCount = 0;
            let failedCount = 0;

            const pendingRecordsFindCondition = {
                lob: Constants.PRODUCT_TYPE_MAPPING.motor,
                status: Constants.B2C_LOST_RENEWALS_STATUS.DEFAULT,
            };
            const options = {
                limit: processingBatchSize,
            };
            const pendingRecords = await this.b2CLostRenewalsRepository.find(pendingRecordsFindCondition, {}, options);
            // mark these records as processing
            await this.b2CLostRenewalsRepository.updateMany(
                pendingRecords.map((record) => ({
                    filter: { _id: record._id },
                    update: { status: Constants.B2C_LOST_RENEWALS_STATUS.IN_PROGRESS },
                })),
            );

            for (const record of pendingRecords) {
                const result = await this.processSingleLeadAndUpdate(
                    record.itms_ticket_id,
                    record._id,
                    itmsSelectQuery,
                );
                if (result && result.status === Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS) {
                    successCount++;
                } else {
                    failedCount++;
                }
            }
            return {
                status: 200,
                message: `Processed ${pendingRecords.length} records. Success: ${successCount}, Failed: ${failedCount}`,
            };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async processSingleLeadAndUpdate(ticketId: number, recordId: any, itmsSelectQuery: string[]) {
        try {
            const existingSuccessRecord = await this.b2CLostRenewalsRepository.find(
                {
                    itms_ticket_id: ticketId,
                    lob: Constants.PRODUCT_TYPE_MAPPING.motor,
                    status: Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS,
                    _id: { $ne: recordId },
                },
                {},
            );

            if (existingSuccessRecord && existingSuccessRecord.length > 0) {
                await this.b2CLostRenewalsRepository.update(recordId.toString(), {
                    status: Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
                    failed_reason: "duplicate lead",
                });
                return {
                    itms_ticket_id: ticketId,
                    status: Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
                    failed_reason: "duplicate lead",
                };
            }

            console.log("Processing record:", ticketId);
            const result = await this.processSingleLead(ticketId, itmsSelectQuery);
            console.log("Result:", result);

            if (result && result.status === Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS) {
                await this.b2CLostRenewalsRepository.update(recordId.toString(), {
                    ...result,
                    status: Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS,
                });
            } else if (result) {
                await this.b2CLostRenewalsRepository.update(recordId.toString(), {
                    ...result,
                    status: Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
                });
            }
            console.log("Updated record:", recordId);
            return result;
        } catch (err) {
            await this.b2CLostRenewalsRepository.update(recordId.toString(), {
                status: Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
                failed_reason: `Error: ${err.message}`,
            });
            return {
                itms_ticket_id: ticketId,
                status: Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
                failed_reason: `Error: ${err.message}`,
            };
        }
    }

    private async extractRequestIdsFromExcel(file: Express.Multer.File): Promise<number[]> {
        try {
            const workbook = xlsx.read(file.buffer, { type: "buffer" });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            const sheetData = xlsx.utils.sheet_to_json<Record<string, any>>(sheet);
            const rowData: string[] = xlsx.utils.sheet_to_json(sheet, { header: 1 })[0] as string[];

            // Normalize headers to handle whitespace
            const normalizedHeaders = rowData.map((header) => (typeof header === "string" ? header.trim() : header));

            // Check if "Request Id" column exists
            const requestIdColumnIndex = normalizedHeaders.findIndex(
                (header) => header && header.toLowerCase().trim() === "request id",
            );

            if (requestIdColumnIndex === -1) {
                throw ResponseFormatter.getFormattedError("BLRS016", 'Column "Request Id" not found in Excel file');
            }

            // Extract Request Id values
            const requestIds: number[] = [];
            const normalizedSheetData = sheetData.map((row) => {
                const normalizedRow: Record<string, any> = {};
                for (const key in row) {
                    if (Object.prototype.hasOwnProperty.call(row, key)) {
                        normalizedRow[key.trim()] = row[key];
                    }
                }
                return normalizedRow;
            });

            for (const row of normalizedSheetData) {
                const requestIdKey = Object.keys(row).find((key) => key && key.toLowerCase().trim() === "request id");
                if (requestIdKey && row[requestIdKey]) {
                    const requestId =
                        typeof row[requestIdKey] === "number"
                            ? row[requestIdKey]
                            : parseInt(String(row[requestIdKey]).trim(), 10);
                    if (!isNaN(requestId)) {
                        requestIds.push(requestId);
                    }
                }
            }

            return requestIds;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS017", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async prepareDataForLmw(data: any, rtoDetails: any) {
        try {
            const customerName = `${data?.cusFirstName} ${data?.cusLastName}`;
            const registrationDate = moment(rtoDetails?.registration_date || data?.registrationDate).format(
                "YYYY-MM-DD",
            );
            const manufactureDate = moment(rtoDetails?.manufacturing_date || data?.manufacturingDate).format(
                "YYYY-MM-DD",
            );
            const dateData = this.calculateRtoData(data, rtoDetails);

            let decryptedMobile = "";
            let decryptedEmail = "";

            let decryptObj: any = {};
            if (data?.cusMobile && !isMobilePhone(data?.cusMobile)) {
                decryptObj.mobile = data?.cusMobile;
            }
            if (data?.cusEmail && !isEmail(data?.cusEmail)) {
                decryptObj.email = data?.cusEmail;
            }

            if (Object.keys(decryptObj).length > 0) {
                decryptObj = await this.encryptionService.getDecrypt(decryptObj, String(data?.registrationNo));
                if (decryptObj?.mobile) {
                    decryptedMobile = decryptObj.mobile;
                }
                if (decryptObj?.email) {
                    decryptedEmail = decryptObj.email;
                }
            }

            // get Variant Id
            const variantId: string = data?.variantId;
            const vehicleType = data?.vehicleType;
            let versionId = variantId;
            if (versionId && vehicleType == Number(Constants.vehicleCategoryMapping["car"])) {
                const versionIdApiResponse = await this.brokerageServiceAPIService.getCentralVersionId(
                    { versionId: versionId },
                    String(data?.registrationNo),
                );

                if (
                    versionIdApiResponse.data?.parentVersionId &&
                    !Array.isArray(versionIdApiResponse.data.parentVersionId)
                ) {
                    versionId = versionIdApiResponse.data.parentVersionId;
                }
            }
            const lmwSavedLead: any = {};
            let customerGender = data?.gender;
            if (customerGender) {
                customerGender = customerGender.charAt(0).toUpperCase() + customerGender.slice(1).toLowerCase();
            }
            lmwSavedLead.current_step = "";
            lmwSavedLead.eligibleForLMS = false;
            lmwSavedLead.mobile_number = data?.cusMobile ? ValidationUtility.trim(data?.cusMobile) : "";
            lmwSavedLead.customer_name = customerName ? ValidationUtility.removeNameSalution(customerName.trim()) : "";
            lmwSavedLead.customer_first_name = customerName.split(" ")[0] || "";
            lmwSavedLead.customer_last_name = customerName.split(" ")[1] || "";
            lmwSavedLead.customer_type = data.customer_type ? data.customer_type : "I";
            lmwSavedLead.customer_email = data?.cusEmail ? data?.cusEmail?.trim() : "";
            lmwSavedLead.registration_number = data?.registrationNo ? data.registrationNo.toUpperCase().trim() : "";
            lmwSavedLead.registration_date = registrationDate;
            lmwSavedLead.registration_year = registrationDate ? moment(registrationDate).year() : "";
            lmwSavedLead.manufacturing_date = manufactureDate;
            lmwSavedLead.manufacturing_year = manufactureDate ? moment(manufactureDate).year() : "";
            lmwSavedLead.central_make_id = data?.makeId || "";
            lmwSavedLead.central_make_name = data?.makeName || "";
            lmwSavedLead.central_model_id = data?.parentId ? data.parentId : data?.modelId;
            lmwSavedLead.central_model_name = data?.modelName || "";
            lmwSavedLead.central_version_id = versionId || "";
            lmwSavedLead.central_version_name = data?.varientName || "";
            lmwSavedLead.vehicle_sub_category = data.vehicle_sub_category ? data.vehicle_sub_category : "";
            lmwSavedLead.fuel_type =
                data.vehicleType == Constants.vehicleCategoryMapping.bike ? "Petrol" : data.fuelName;
            lmwSavedLead.seats = data.seats ? data.seats : "";
            lmwSavedLead.cc = data?.engineCapacity || "";
            lmwSavedLead.gvw = data.gvw ? data.gvw : "";
            lmwSavedLead.remarks = data.remarks ? data.remarks : "";
            lmwSavedLead.rto_code = rtoDetails?.rto_code || data?.rto || "";
            lmwSavedLead.rto_name = rtoDetails?.rto_name || "";
            lmwSavedLead.rto_city_id = data?.carCityId || "";
            lmwSavedLead.rto_city_name = data?.carCityName || "";
            lmwSavedLead.is_payment_before_proposal_journey = data.is_payment_before_proposal_journey
                ? data.is_payment_before_proposal_journey
                : 0;
            lmwSavedLead.kyc_status = data.kyc_status ? data.kyc_status : "";
            lmwSavedLead.lead_type = "Rollover";
            lmwSavedLead.page_template_name = data.pageTemplateName ? data.pageTemplateName : "";
            lmwSavedLead.code = data.code ? data.code : "";
            lmwSavedLead.vehicle_category = Constants.RENEWAL_VEHICLE_TYPE[data?.vehicleType];
            lmwSavedLead.previous_insurer_id = rtoDetails?.insurer_id || data?.gibplInsurerId || "";
            lmwSavedLead.previous_insurer_name = rtoDetails?.insurer_name || data?.insuranceCompany || "";
            lmwSavedLead.pyp_end_date = dateData.pypEndDate || null;
            lmwSavedLead.pyp_policy_expired = "";
            lmwSavedLead.prev_ncb_percent = data?.ncbPercent || "";
            lmwSavedLead.prev_ncb_percent_real = lmwSavedLead.prev_ncb_percent;
            lmwSavedLead.pyp_end_date_real = lmwSavedLead.pyp_end_date;
            lmwSavedLead.previous_claim = "No";
            lmwSavedLead.policy_expired = data.policy_expired ? data.policy_expired : "";
            lmwSavedLead.policy_exp_before_90_days = -1;
            lmwSavedLead.stage = "lead";
            lmwSavedLead.status = 1;
            lmwSavedLead.sub_status = 1;
            lmwSavedLead.selected_quote = "";
            lmwSavedLead.filters = {};
            lmwSavedLead.lms_response = data.lms_response ? data.lms_response : "";

            lmwSavedLead.source = Constants.source.B2C;
            lmwSavedLead.sub_source = Constants.subSource.InsuranceDekho;
            lmwSavedLead.medium = "Lost Renewals";
            lmwSavedLead.request_medium = "ITMS";
            lmwSavedLead.updated_by = data?.sourceCreatorId || "";
            lmwSavedLead.customer_alt_mobile = data.customer_alt_mobile
                ? ValidationUtility.trim(data.customer_alt_mobile)
                : "";
            lmwSavedLead.is_qc_bypass = 0;
            lmwSavedLead.user_detail = {};
            lmwSavedLead.user_detail.is_qc_requested = 0;
            lmwSavedLead.is_lpg_cng_kit = 0;
            lmwSavedLead.lpg_cng_kit_value = 0;
            lmwSavedLead.whatsapp_opt_in = "Yes";

            lmwSavedLead.decrypted_pi = {};
            lmwSavedLead.proposal_detail = {};
            lmwSavedLead.proposal_detail.tp_policy_end_date = rtoDetails?.insurance_upto;
            lmwSavedLead.tp_policy_end_date = rtoDetails?.insurance_upto;
            lmwSavedLead.proposal_detail.tp_policy_insurer_id = rtoDetails?.insurer_id;
            lmwSavedLead.proposal_detail.tp_policy_no = rtoDetails?.policy_number || "";
            lmwSavedLead.decrypted_pi.customer_email = decryptedEmail?.trim();
            lmwSavedLead.decrypted_pi.mobile_number = decryptedMobile?.trim();
            lmwSavedLead.user_detail.creatorType = data?.creatorType || "";

            if (!data.rto_city_id && data.rto_code) {
                if (rtoDetails) {
                    lmwSavedLead.rto_city_id = rtoDetails.cityId;
                    lmwSavedLead.rto_city_name = rtoDetails.city;
                }
            }

            if (!("tenant_id" in data) || !data.tenant_id) {
                const mosDetails = await this.motorLeadLMWService.fetchTenantData(
                    data.source,
                    data.sub_source,
                    String(data.itms_ticket_id),
                );
                data.tenant_id = mosDetails?.tenant?.id;
            }
            lmwSavedLead.tenant_id = data.tenant_id;
            lmwSavedLead.mobile_number_decrypted = decryptedMobile;
            lmwSavedLead.customer_email_decrypted = decryptedEmail;
            lmwSavedLead.creatorIamId = data?.userUuid || "";
            lmwSavedLead.is_renewal = rtoDetails ? 1 : 0;
            lmwSavedLead.customer_gender = customerGender;
            lmwSavedLead.is_company_car = data.ownerType != 1 ? 1 : 0;
            lmwSavedLead.policy_doc_link = "";
            lmwSavedLead.itms_end_date = dateData?.itmsEndDate;
            return lmwSavedLead;
        } catch (err) {
            return Promise.resolve({ error: JSON.stringify(err) });
        }
    }

    private calculateRtoData(data: any, rtoDetails: any) {
        const response: any = {
            pypEndDate: "",
            itmsEndDate: moment(data?.policyEndDate)
                .add(Math.ceil(moment().diff(moment(data?.policyEndDate), "days") / 365), "years")
                .subtract(1, "days")
                .format("YYYY-MM-DD"),
        };

        if (!rtoDetails?.insurance_upto) {
            return response;
        }

        const rtoDateDiff = moment(rtoDetails?.insurance_upto).diff(moment(), "days");
        if (rtoDateDiff > 365) {
            response.pypEndDate = moment(data?.policyEndDate)
                .add(Math.ceil(moment().diff(moment(data?.policyEndDate), "days") / 365), "years")
                .subtract(1, "days")
                .format("YYYY-MM-DD");
        } else {
            response.pypEndDate = moment(rtoDetails?.insurance_upto).format("YYYY-MM-DD");
        }
        return response;
    }

    public async sendB2cLostRenewalsCommunication(productType: string, query: IB2CLostRenewals) {
        try {
            const { medium, remaining_days } = query;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                await this.sendB2cLostRenewalsCommunicationForMotor(remaining_days, medium);
            }
            return Promise.resolve({ status: 200, message: "Communications Sent Successfully" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async sendB2cLostRenewalsCommunicationForMotor(term: number, source: string) {
        try {
            const pypEndDate = moment().add(term, "days").format("YYYY-MM-DD");
            const findCondition = {
                lob: Constants.PRODUCT_TYPE_MAPPING.motor,
                status: Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS,
                itms_end_date: pypEndDate,
                [`comm_status.${term}`]: { $exists: false },
                isCommSent: true,
            };
            const options = {
                limit: Constants.B2C_LOST_RENEWALS_PROCESSING_COUNT,
            };
            const commToSendTickets = await this.b2CLostRenewalsRepository.find(findCondition, {}, options);

            for (let i = 0; i < commToSendTickets.length; i += 5) {
                const batch = commToSendTickets.slice(i, i + 5);
                const batchResults = await Promise.allSettled(
                    batch.map((ticket) => this.processSingleTicketComm(ticket, term, source)),
                );

                const updates = batchResults
                    .filter((res) => res.status === "fulfilled" && res.value)
                    .map((res: any) => ({
                        filter: { _id: res.value._id },
                        update: { $set: res.value.update },
                    }));

                await this.b2CLostRenewalsRepository.updateMany(updates);
            }
            return true;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLR004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async processSingleTicketComm(ticket: any, term: number, source: string) {
        try {
            const link =
                Constants.B2C_FRONTEND_BASE_URL + Constants.B2C_QUOTES_PAGE_END_POINT + `${ticket.lmw_mongo_id}`;

            const utmData = await this.utmTrackerService.generateUtmLink(
                link,
                ticket.lmw_mongo_id,
                ticket.itms_ticket_id,
                ticket.utm_campaign,
                source,
                Constants.B2C_LOST_RENEWALS_UTM_MEDIUM_MAPPING[source.toLowerCase()],
                { utm_term: term },
            );

            const prepareWhatsappData = this.prepareWhatsappCommData(ticket, utmData);

            const commResponse = await this.whatsAppCommunicationService.sendWhatsAppCommunication(
                Constants.MODULE_NAMES.B2C_LOST_RENEWALS,
                prepareWhatsappData,
                ticket.lmw_mongo_id,
            );

            return {
                _id: ticket._id,
                update: {
                    [`comm_status.${term}`]: commResponse?.whatsapp_status?.SUCCESS_IDS?.length
                        ? Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS
                        : Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
                    [`tracking_id.${term}`]: utmData?.trackingId,
                },
            };
        } catch (error) {
            console.error(`Error processing ticket ID ${ticket.itms_ticket_id}:`, error);
            return {
                _id: ticket._id,
                update: {
                    [`comm_status.${term}`]: Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
                },
            };
        }
    }

    private prepareWhatsappCommData(ticketData: any, utmData: any) {
        const dataObj = {
            RENEWAL_LINK: utmData?.shortnedUrl?.split("/").pop(),
            expiry: ticketData?.pyp_end_date,
            mm: ticketData?.make_model_name,
            reg_no: ticketData?.registration_number,
            cust_name: ticketData?.customer_name,
        };
        const preparedData = {
            data: {
                to: ticketData?.mobile,
                template_name: Constants.B2C_LOST_RENEWALS_TEMPLATE_NAME,
                data_attributes: dataObj,
            },
        };
        return preparedData;
    }

    public async sendToLms(productType: string, limit?: number) {
        try {
            let response;
            if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.sendToLmsForMotor(limit);
            }
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async sendToLmsForMotor(limit?: number) {
        try {
            // Fetch b2cLostRenewals records where isSentToLms flag is true and send_to_lms is 0 (not yet sent)
            const findCondition: any = {
                lob: Constants.PRODUCT_TYPE_MAPPING.motor,
                status: Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS,
                isSentToLms: true,
                send_to_lms: 0,
            };

            const lmsLimit = limit || Constants.B2C_LOST_RENEWALS_PROCESSING_COUNT;
            const b2cLostRenewalRecords = await this.b2CLostRenewalsRepository.find(
                findCondition,
                {},
                { limit: lmsLimit },
            );

            if (!b2cLostRenewalRecords || b2cLostRenewalRecords.length === 0) {
                return Promise.resolve({
                    status: 200,
                    message: "No records found to send to LMS",
                    data: {
                        total: 0,
                        success: 0,
                        failed: 0,
                        results: [],
                    },
                });
            }

            const results = [];
            let successCount = 0;
            let failedCount = 0;

            // Process each record
            for (const record of b2cLostRenewalRecords) {
                const result: any = {
                    itms_ticket_id: record.itms_ticket_id,
                    lmw_mongo_id: record.lmw_mongo_id,
                    status: Constants.B2C_LOST_RENEWALS_STATUS.FAILED,
                    failed_reason: null,
                };

                try {
                    // Check if lmw_mongo_id exists
                    if (!record.lmw_mongo_id) {
                        result.error = "LMW Mongo ID not found for this lead";
                        failedCount++;
                        results.push(result);
                        continue;
                    }

                    // Fetch full lead data from LMW
                    const leadData = await this.motorLmwApiService.getMotorLeadDetails(
                        Constants.MODULE_NAMES.B2C_LOST_RENEWALS,
                        record.lmw_mongo_id,
                        "ITMS",
                    );

                    if (!leadData) {
                        result.error = "Lead data not found in LMW";
                        failedCount++;
                        results.push(result);
                        continue;
                    }

                    // Prepare and send to LMS directly from LMW data with custom overrides (request_id="" and is_renewal="0")
                    const lmsResponse = await this.prepareAndSendToLmsForB2CLostRenewals(leadData, record);

                    // Check if response indicates duplicate lead
                    const isDuplicate = this.checkIfDuplicateResponse(lmsResponse);
                    if (isDuplicate) {
                        // Update record to mark as failed with duplicate error
                        await this.b2CLostRenewalsRepository.update(record._id.toString(), {
                            send_to_lms: 2,
                            failed_reason: "duplicate",
                        });

                        result.status = Constants.B2C_LOST_RENEWALS_STATUS.FAILED;
                        result.error = "duplicate";
                        result.failed_reason = "duplicate";
                        failedCount++;
                        results.push(result);
                        continue;
                    }

                    // Extract lms_lead_id from response (check multiple possible response structures)
                    const lmsLeadId =
                        lmsResponse?.data?.lead_id || lmsResponse?.data?.data?.lead_id || lmsResponse?.lead_id || null;

                    // Update record to mark as successfully sent to LMS
                    const updateData: any = {
                        send_to_lms: 1,
                    };
                    if (lmsLeadId) {
                        updateData.lms_lead_id = lmsLeadId;
                    }
                    await this.b2CLostRenewalsRepository.update(record._id.toString(), updateData);

                    result.status = Constants.B2C_LOST_RENEWALS_STATUS.SUCCESS;
                    result.lms_response = lmsResponse;
                    result.lms_lead_id = lmsLeadId;
                    successCount++;
                    results.push(result);
                } catch (err) {
                    // Check if error indicates duplicate
                    const errorString = JSON.stringify(err).toLowerCase();
                    const errorMessage = (err?.message || "").toLowerCase();
                    const isDuplicateError = errorString.includes("duplicate") || errorMessage.includes("duplicate");

                    // Update record to mark as failed
                    const updateData: any = {
                        send_to_lms: 2,
                    };
                    if (isDuplicateError) {
                        updateData.failed_reason = "duplicate";
                    }
                    await this.b2CLostRenewalsRepository.update(record._id.toString(), updateData);

                    result.status = Constants.B2C_LOST_RENEWALS_STATUS.FAILED;
                    result.error = isDuplicateError ? "duplicate" : err.message || JSON.stringify(err);
                    result.failed_reason = isDuplicateError ? "duplicate" : null;
                    failedCount++;
                    results.push(result);
                }
            }

            return Promise.resolve({
                status: 200,
                message: `Processed ${b2cLostRenewalRecords.length} records. Success: ${successCount}, Failed: ${failedCount}`,
                data: {
                    total: b2cLostRenewalRecords.length,
                    success: successCount,
                    failed: failedCount,
                    results: results,
                },
            });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareAndSendToLmsForB2CLostRenewals(leadData: any, record: any) {
        try {
            // Prepare LMS data directly from nested LMW structure with custom overrides for B2C lost renewals
            const preparedData = await this.prepareLMSDataForB2CLostRenewals(leadData, record);

            // Validate LMS data
            const lmsValidations = await this.checkLmsValidationsForB2C(preparedData);
            if (!lmsValidations.status) {
                throw ResponseFormatter.getFormattedError("BLRS020", lmsValidations.message);
            }

            // Send to LMS using existing service
            const pushToLMS = await this.motorLmsApiService.sendPreparedDataToLMS(preparedData);
            return Promise.resolve(pushToLMS);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS021", MessageConstants.FAILED_PUSH_LMS, detail),
            );
        }
    }

    private async prepareLMSDataForB2CLostRenewals(leadData: any, record: any) {
        try {
            const lead = leadData?.lead || {};
            const proposal = leadData?.proposal || {};

            // Format dates
            const formatDate = (date: any) => {
                if (!date) return "";
                if (typeof date === "string") {
                    return moment(date).format("YYYY-MM-DD");
                }
                return moment(date).format("YYYY-MM-DD");
            };

            // Format filters if it's an object
            let filters = lead.filters;
            if (filters && typeof filters === "object") {
                filters = JSON.stringify(filters);
            }
            const filtersArray = filters ? JSON.parse(filters) : {};

            // Handle decryption of mobile and email
            let mobileNumber = lead.mobile_number || proposal.customer_mobile || "";
            let email = lead.customer_email || proposal.customer_email || "";

            // Check if mobile/email need decryption
            let decryptObj: any = {};
            if (mobileNumber && !isMobilePhone(mobileNumber)) {
                decryptObj.mobile = mobileNumber;
            }
            if (email && !isEmail(email)) {
                decryptObj.email = email;
            }

            // Decrypt if needed
            if (Object.keys(decryptObj).length > 0) {
                decryptObj = await this.encryptionService.getDecrypt(
                    decryptObj,
                    String(record.registration_number || lead.registration_number || record.itms_ticket_id),
                );
                if (decryptObj?.mobile) {
                    mobileNumber = decryptObj.mobile;
                }
                if (decryptObj?.email) {
                    email = decryptObj.email;
                }
            }

            // Handle customer name splitting
            const customerName = lead.customer_name || proposal.customer_name || "";
            let customerFirstName = lead.customer_first_name || "";
            let customerLastName = lead.customer_last_name || "";
            if (customerName && !customerFirstName) {
                const nameParts = StringUtility.getName(customerName);
                customerFirstName = nameParts.firstName;
                customerLastName = nameParts.lastName;
            }

            // Format addons
            const formattedAddons = lead?.pre_selectedAddons
                ?.map((addon) => {
                    return addon
                        .split("_")
                        .map((word: string, index: number) =>
                            index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1),
                        )
                        .join("");
                })
                .join(", ");

            // Calculate NCB
            const prevNcbvalue = lead.prev_ncb_percent || lead.prev_ncb_percent_real || 0;

            const resultObject: any = {
                request_id: "", // Empty for B2C lost renewals
                lead_id: record.lmw_mongo_id || lead._id || lead.id || "",
                mobile_number: mobileNumber,
                mobile_number_decrypted: mobileNumber,
                customer_name: customerName,
                customer_email: email,
                customer_type: lead.customer_type || "I",
                customer_email_decrypted: email,
                registration_number: lead.registration_number || proposal.registration_number || "",
                central_make_id: lead.central_make_id || "",
                central_model_id: lead.central_model_id || "",
                central_version_id: lead.central_version_id || "",
                central_make_name: lead.central_make_name || "",
                central_model_name: lead.central_model_name || "",
                central_version_name: lead.central_version_name || "",
                manufacturing_date: formatDate(lead.manufacturing_date),
                manufacturing_year:
                    lead.manufacturing_year || (lead.manufacturing_date ? moment(lead.manufacturing_date).year() : ""),
                registration_date: formatDate(lead.registration_date),
                registration_year:
                    lead.registration_year || (lead.registration_date ? moment(lead.registration_date).year() : ""),
                vehicle_category: lead.vehicle_category || "",
                fuel_type: lead.fuel_type || "",
                cc: lead.cc || "",
                make_model_name: `${lead.central_make_name || ""} ${lead.central_model_name || ""}`.trim(),
                rto_code: lead.rto_code || "",
                rto_name: lead.rto_name || "",
                rto_city_id: lead.rto_city_id || "",
                rto_city_name: lead.rto_city_name || "",
                previous_insurer_id: lead.previous_insurer_id || "",
                previous_insurer_name: lead.previous_insurer_name || "",
                pyp_start_date: formatDate(lead.pyp_start_date),
                pyp_end_date: formatDate(record?.pyp_end_date),
                pyp_year_claim_taken: lead.pyp_year_claim_taken || "",
                prev_ncb_percent: prevNcbvalue,
                prev_idv: lead.prev_idv || "",
                prev_policy_type: lead.previous_policy_type || "",
                prev_premium: lead.prev_premium || "",
                policy_start_date: formatDate(lead.policy_start_date),
                policy_end_date: formatDate(lead.policy_end_date),
                lead_type: lead.lead_type || "",
                medium: lead.medium || "",
                is_renewal: "0", // Set to 0 for B2C lost renewals
                source: lead.source || "",
                sub_source: Constants.subSource.LOST_RENEWALS || "",
                source_id: lead.source_id || 1,
                sub_source_id: lead.sub_source_id || 1,
                status: lead.status || lead.stage || "",
                sub_status: lead.sub_status || "",
                stage: lead.stage || "",
                policy_exp_before_90_days: 1,
                dealer_type: lead.dealer_type || "",
                broker_name: lead.broker_name || "",
                tp_policy_start_date: formatDate(lead.tp_policy_start_date || proposal.tp_policy_start_date),
                tp_policy_end_date: formatDate(lead.tp_policy_end_date || proposal.tp_policy_end_date),
                od_policy_start_date: formatDate(lead.od_policy_start_date),
                od_policy_end_date: formatDate(lead.od_policy_end_date),
                tp_policy_insurer_id: lead.tp_policy_insurer_id || proposal.tp_policy_insurer_id || "",
                tp_policy_number: lead.tp_policy_number || proposal.tp_policy_no || "",
                filters: filters || "{}",
                pre_selectedAddons: formattedAddons,
                request_medium: lead.request_medium || lead.medium || "",
                seats: lead.seats || "",
                gvw: lead.gvw || "",
                policy_type: lead?.renewal_policy_type || filtersArray?.policyType || lead.previous_policy_type,
                previous_policy_type: filtersArray?.policyType || lead.previous_policy_type,
                is_otp: -1,
                is_verified: false,
                customer_first_name: customerFirstName,
                customer_last_name: customerLastName,
                utm_source: "b2c_lost_renewals",
            };

            return Promise.resolve(resultObject);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS022", MessageConstants.FAILED_PREPARE_DATA, detail),
            );
        }
    }

    private checkIfDuplicateResponse(lmsResponse: any): boolean {
        try {
            if (!lmsResponse) return false;

            // Check various possible duplicate indicators in the response
            const responseString = JSON.stringify(lmsResponse).toLowerCase();
            const message = (
                lmsResponse?.message ||
                lmsResponse?.data?.message ||
                lmsResponse?.error?.message ||
                ""
            ).toLowerCase();
            const status = (lmsResponse?.status || lmsResponse?.data?.status || "").toLowerCase();

            // Check if response contains duplicate indicators
            const duplicateIndicators = [
                "duplicate",
                "already exists",
                "already exist",
                "lead already",
                "duplicate lead",
            ];

            return duplicateIndicators.some(
                (indicator) =>
                    responseString.includes(indicator) || message.includes(indicator) || status.includes(indicator),
            );
        } catch (error) {
            return false;
        }
    }

    private async checkLmsValidationsForB2C(lmsPushData: any) {
        try {
            let error = 0;
            let message = "";
            const requiredFields = Constants.LMS_FIELDS.requiredFields;

            requiredFields.forEach((fieldName) => {
                if (!ValidationUtility.validateField(lmsPushData, fieldName)) {
                    error = 1;
                    message += ` ${fieldName} is required`;
                }
            });

            return error ? { message, status: false } : { status: true };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BLRS023", MessageConstants.FAILED_VALIDATION, detail),
            );
        }
    }
}
