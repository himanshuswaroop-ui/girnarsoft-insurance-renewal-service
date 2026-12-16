import { Injectable } from "@nestjs/common";
import { MotorOfflineBookingQueryDto, MotorOfflineDataDto, UpdateLmsQueryDto } from "../dto/motorOfflineModule.dto";
import { ILmsData, IMotorOfflineData, IParsedData } from "../interfaces/motorOfflineModule.interface";
import { MotorOfflineBookingRepository } from "../repositories/motorOfflineModule.repository";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { StringUtility } from "src/lib/stringUtility.lib";
import { ILooseObject } from "src/helper/Utils";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import ItmsApiV1Service from "src/core/common/services/itmsV1ApiService";
import { ServiceError } from "src/decorators/service-error.decorator";
import { ValidationUtility } from "src/lib/validationUtility.lib";

@Injectable()
export class MotorOfflineBookingService {
    constructor(
        private motorOfflineBookingRepository: MotorOfflineBookingRepository,
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private s3UtilityService: S3UtilityService,
        private itmsV1ApiService: ItmsApiV1Service,
    ) {}

    async createMotorOfflineRequest(reqBody: MotorOfflineBookingQueryDto) {
        let savedLead: any;
        try {
            // Must run before anything is persisted or punched to ITMS: a policy doc belonging to a
            // different vehicle would otherwise create a Mongo record and an ITMS ticket that have to
            // be cleaned up by hand.
            this.validateRegistrationNumber(reqBody.parsedData, reqBody.lmsData);
            const prepareDbData: IMotorOfflineData = await this.prepareDataToSave(reqBody.parsedData, reqBody.lmsData);
            savedLead = await this.checkAndCreateData(prepareDbData);
            const dataFile = await this.s3UtilityService.downloadFileFromSignedUrl(reqBody.parsedData.policy_url);
            if (!dataFile) {
                throw ResponseFormatter.getFormattedError("MOS001", MessageConstants.FILE_NOT_FOUND);
            }
            const fileObj = {
                buffer: dataFile,
                originalname: reqBody?.parsedData?.name + ".pdf" || "tmp_policy" + ".pdf",
            };

            const itms_request_id = await this.createAndBookTicket(
                reqBody.parsedData,
                reqBody.lmsData,
                fileObj,
                savedLead,
            );
            return Promise.resolve({ message: "Data Saved", status: 200, itms_ticket_id: itms_request_id });
        } catch (error) {
            console.log(error);
            const stageError = JSON.stringify(error);
            if (savedLead && savedLead?.id) {
                await this.motorOfflineBookingRepository.update(savedLead._id, { error: stageError });
            }
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            const detail = error?.message ? JSON.stringify(error.message) : JSON.stringify(error);
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOS003", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    /**
     * Guards against an agent uploading a policy doc that belongs to a different vehicle.
     * Both registration numbers are normalized first, since the parser may return "UP-32-JC-1723"
     * while LMS stores "UP32JC1723".
     * Not decorated with @ServiceError: the errors thrown here already carry code + message, which
     * the decorator would pass through untouched.
     */
    validateRegistrationNumber(parsedData: IParsedData, lmsData: ILmsData): void {
        const parsedRegNo = ValidationUtility.normalizeRegistrationNumber(parsedData?.registration_number);
        const lmsRegNo = ValidationUtility.normalizeRegistrationNumber(lmsData?.registration_number);

        if (!lmsRegNo) {
            throw ResponseFormatter.getFormattedError(
                "MOS016",
                MessageConstants.MOTOR_OFFLINE_BOOKING.REG_NO_MISSING_IN_LMS,
                JSON.stringify({ lead_id: lmsData?.lead_id }),
                MessageConstants.MOTOR_OFFLINE_BOOKING.REG_NO_MISSING_IN_LMS,
            );
        }
        if (!parsedRegNo) {
            throw ResponseFormatter.getFormattedError(
                "MOS015",
                MessageConstants.MOTOR_OFFLINE_BOOKING.REG_NO_NOT_PARSED,
                JSON.stringify({ lead_id: lmsData?.lead_id, lmsRegNo }),
                MessageConstants.MOTOR_OFFLINE_BOOKING.REG_NO_NOT_PARSED,
            );
        }
        if (parsedRegNo !== lmsRegNo) {
            throw ResponseFormatter.getFormattedError(
                "MOS014",
                MessageConstants.MOTOR_OFFLINE_BOOKING.REG_NO_MISMATCH,
                JSON.stringify({ lead_id: lmsData?.lead_id, parsedRegNo, lmsRegNo }),
                MessageConstants.MOTOR_OFFLINE_BOOKING.REG_NO_MISMATCH,
            );
        }
    }

    @ServiceError("MOS009", MessageConstants.MOTOR_OFFLINE_BOOKING.CREATE_AND_BOOK_TICKET_ERROR)
    async createAndBookTicket(parsedData: IParsedData, lmsData: ILmsData, fileObj: any, dbRecord: IMotorOfflineData) {
        let itms_request_id = dbRecord?.itms_ticket_id || -1;
        if (dbRecord.stage === Constants.MOTOR_OFFLINE_STAGE.NEW_CASE && itms_request_id === -1) {
            itms_request_id = await this.createOfflineBooking(parsedData, lmsData, dbRecord._id);
        }

        await this.bookOfflinePolicy(fileObj, itms_request_id, dbRecord._id);

        return Promise.resolve(itms_request_id);
    }

    @ServiceError("MOS010", MessageConstants.MOTOR_OFFLINE_BOOKING.PREPARE_DATA_ERROR)
    async prepareDataToSave(parsedData: IParsedData, lmsData: ILmsData) {
        let firstName: string;
        let lastName: string;
        if (lmsData?.customer_name && !lmsData?.customer_lastname) {
            ({ firstName, lastName } = StringUtility.getName(lmsData?.customer_name));
        }
        const dbData = {
            lms_id: lmsData.lead_id || "",
            itms_ticket_id: -1,
            first_name: firstName || lmsData?.customer_firstname || "",
            last_name: lastName || lmsData?.customer_lastname || "",
            registration_number: parsedData?.registration_number || lmsData?.registration_number,
            policy_number: parsedData?.policy_number || "",
            policy_doc: parsedData?.policy_url?.split("?")[0] || "",
            premium: String(parsedData?.premium || 0),
            vehicle_type: parsedData?.vehicle_type || lmsData?.vehicle_type,
            customer_mobile: lmsData?.customer_mobile || "",
            booked_at_lms: false,
            picked_count: 0,
            stage: Constants.MOTOR_OFFLINE_STAGE.NEW_CASE,
        };
        return Promise.resolve(dbData);
    }

    @ServiceError("MOS011", MessageConstants.MOTOR_OFFLINE_BOOKING.CHECK_AND_CREATE_DATA_ERROR)
    async checkAndCreateData(data: IMotorOfflineData) {
        const existingLead = await this.motorOfflineBookingRepository.findOne({ lms_id: data.lms_id });
        if (existingLead == null) {
            const savedLead = await this.motorOfflineBookingRepository.create(data);
            data._id = savedLead._id;
        } else if (
            Number(existingLead.stage) === Constants.MOTOR_OFFLINE_STAGE.SYNCED_AT_LMS &&
            !existingLead.booked_at_lms
        ) {
            data.offline_create_response = "";
            data.offline_booking_response = "";
            data.lms_booked_response = "";
            data = await this.motorOfflineBookingRepository.update(existingLead._id, data);
        } else {
            data = existingLead;
        }
        return Promise.resolve(data);
    }

    @ServiceError("MOS004", MessageConstants.MOTOR_OFFLINE_BOOKING.CREATE_OFFLINE_POLICY_ERROR)
    async createOfflineBooking(parserdData: IParsedData, lmsData: ILmsData, lead_id: string) {
        const offlineData = await this.createOfflineData(parserdData, lmsData);
        const apiResponse = await this.itmsV1ApiService.createOfflinePolicy(offlineData, lead_id);
        let ticketId = apiResponse?.data?.ticketId;

        // ITMS rejected the punch as a duplicate. It answers HTTP 200 with duplicate:1 and the id of the
        // case it matched, so treat create as idempotent instead of failing the lead permanently:
        //  - 6011 "Request already exists"  -> the match is by insurer + policy number + the SAME gcd code,
        //    and this flow always punches with our own dealer/gcd, so the existing case is ours. Adopt it.
        //  - 6012 "Case already booked"     -> terminal, the policy is booked; surface it and stop retrying.
        if (!ticketId && apiResponse?.data?.duplicate && apiResponse?.data?.existingTicketId) {
            const itmsErrorCode = Number(apiResponse?.error?.[0]?.code);
            if (itmsErrorCode === Constants.MOTOR_OFFLINE_ITMS_DUPLICATE_CODE.REQUEST_ALREADY_EXISTS) {
                ticketId = apiResponse.data.existingTicketId;
            }
        }

        if (!ticketId) {
            throw apiResponse?.message || MessageConstants.MOTOR_OFFLINE_BOOKING.FAILED_TO_CREATE_TICKET_IN_ITMS;
        }
        const updateData = {
            itms_ticket_id: ticketId,
            offline_create_response: apiResponse,
            stage: Constants.MOTOR_OFFLINE_STAGE.ITMS_TICKET_CREATED,
        };
        await this.motorOfflineBookingRepository.update(lead_id, updateData);

        return Promise.resolve(ticketId);
    }

    @ServiceError("MOS005", MessageConstants.MOTOR_OFFLINE_BOOKING.OFFLINE_REQ_OBJ_ERROR)
    async createOfflineData(parsedData: IParsedData, lmsData: ILmsData) {
        let firstName: string;
        let lastName: string;
        if (lmsData?.customer_name && !lmsData?.customer_lastname) {
            ({ firstName, lastName } = StringUtility.getName(lmsData?.customer_name));
        }

        const offlineData = {
            customer: {
                birthday: "",
                gender: "",
                occupation: "",
                city: "",
                dealer_id: Constants.MOTOR_OFFLINE_CONSTANT.dealerId,
                gcd_code: Constants.MOTOR_OFFLINE_CONSTANT.gcdCode,
            },
            address: {
                address_line_1: parsedData?.address,
                city: lmsData?.customer_city_id,
                state: "",
                country_code: Constants.MOTOR_OFFLINE_CONSTANT.countryCode,
                postal_code: parsedData?.pincode,
                address_type: 1,
                is_primary: 1,
                dealer_org: Constants.MOTOR_OFFLINE_CONSTANT.dealerOrg,
            },
            vehicle: {
                vehicle_type: lmsData?.vehicle_type,
                vehicleSubType: parsedData?.vehicle_sub_type_id,
                vehicleSubUsageType: "",
                registration_no: parsedData?.registration_number,
                make_id: lmsData?.make_id,
                model_id: lmsData?.model_id,
                variant_id: lmsData?.variant_id,
                gibpl_insurer_id: parsedData?.insurer_id || parsedData?.prev_insurer_id,
                MMVInsurerId: "",
                registration_date: lmsData?.registration_date,
                makeModelName: "",
                engineNo: parsedData?.engine_number,
                chassisNo: parsedData?.chassis_number,
                fuel_type: parsedData?.fuel_type,
                seating_capacity: parsedData?.seating_capacity,
                engine_capacity: lmsData?.engine_capacity,
                isDummyMakeModalVariantData: "",
                isDummyModalVariantData: "",
                modelVariantName: "",
                isLpgGasTanker: 0,
                isHarvestor: 0,
                isFlatBeds: 0,
                manufacturing_date: lmsData?.manufacturing_date,
                rto: parsedData?.rto_code,
            },
            ticket: {
                firstName: firstName || lmsData?.customer_firstname,
                lastName: lastName || lmsData?.customer_lastname,
                email: lmsData?.customer_email,
                mobile: lmsData?.customer_mobile,
            },
            insofflineQotes: {
                isCoverNoteDoc: 0,
                source: Constants.MOTOR_OFFLINE_CONSTANT.offlineSource,
                isFusion: false,
                caseType: Constants.MOTOR_OFFLINE_CONSTANT.renewalCaseType,
                inspectionType: 0,
                policyType: Constants.MOTOR_OFFLINE_CONSTANT.policyType[parsedData.policy_type?.toLowerCase()] || 0,
                claimTaken: "",
                previousNcb: "",
                brokerId: 8,
                brokerName: Constants.MOTOR_OFFLINE_CONSTANT.brokerName,
                policyNo: parsedData?.policy_number,
                insurerName: parsedData?.insurer_name,
                gibplInsurerId: parsedData?.insurer_id,
                ncbPercentage: parsedData?.ncb_percent || 0,
                cngLpgKit: "",
                kitType: "",
                cngLpgValue: "",
                parsedId: 0,
                isExecutedParser: 1,
            },
            moreDetail: {
                idvOffered: parsedData?.idv || 0,
                finalOdPremium: parsedData?.od_premium || 0,
                newPloicyStartDate: parsedData?.policy_start_date,
                newPolicyEndDate: parsedData?.policy_end_date,
                ncbGivenOnNewPolicy: parsedData?.ncb_percent || 0,
                totalTpPremium: parsedData?.total_tp_premium || 0,
                serviceTax: parsedData?.total_tax,
                premium: parsedData?.total_premium,
            },
            policyDates: {
                policyIssueDate: parsedData?.policy_issued_date,
            },
            proposalDetails: {
                address: parsedData?.address,
                pincode: parsedData?.pincode,
            },
        };

        return Promise.resolve(offlineData);
    }

    @ServiceError("MOS006", MessageConstants.MOTOR_OFFLINE_BOOKING.UPLOAD_DOC_OFFLINE_POLICY_ERROR)
    async bookOfflinePolicy(policyDoc: any, itms_request_id: number, lead_id: string) {
        const apiResponse = await this.itmsV1ApiService.uploadDocForOfflinePolicy(policyDoc, itms_request_id, lead_id);
        const updateData = {
            offline_booking_response: apiResponse,
            stage: Constants.MOTOR_OFFLINE_STAGE.POLICY_DOC_UPLOADED,
            status: MessageConstants.PAYMENT_DONE_POLICY_NOT_BOOKED,
        };
        await this.motorOfflineBookingRepository.update(lead_id, updateData);
        return Promise.resolve(apiResponse);
    }

    async checkStatusAndUpdateLms(reqQuery: UpdateLmsQueryDto) {
        try {
            const picked_count = reqQuery?.pickedCount || "1";
            const count_range = Constants.MOTOR_OFFLINE_COUNT_RANGE?.[picked_count];
            let findQuery: any = {
                stage: Constants.MOTOR_OFFLINE_STAGE.POLICY_DOC_UPLOADED,
                picked_count: { $gte: count_range?.min, $lte: count_range?.max },
                itms_ticket_id: { $exists: true },
            };
            const limit = +reqQuery?.limit || 20;
            if (reqQuery.itmsTicketId) {
                findQuery = {};
                findQuery.itms_ticket_id = reqQuery.itmsTicketId;
            }
            const projection = { itms_ticket_id: 1, booked_at_lms: 1, lms_id: 1, policy_number: 1, picked_count: 1 };
            const leads = await this.motorOfflineBookingRepository.find(findQuery, projection, {
                limit,
                sortOptions: { _id: 1 },
            });
            for (const lead of leads) {
                const params: ThirdPartyGetDto = {
                    thirdPartyApiLogService: this.thirdPartyApiLogService,
                    url:
                        Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                        Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.FETCH_DETAILS.URL +
                        lead.itms_ticket_id,
                    apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.FETCH_DETAILS.API_NAME,
                    headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                    leadId: lead._id,
                };

                const itmsResponse = await this.thirdPartyUtility.get2(params);
                if (Constants.MOTOR_OFFLINE_ELIGIBLE_STATUS.includes(itmsResponse?.data?.statusId)) {
                    const updateLms = await this.updateLmsStatus(
                        lead.lms_id,
                        lead._id,
                        lead.policy_number,
                        itmsResponse?.data?.statusId,
                    );
                }
                this.motorOfflineBookingRepository.update(lead._id, { picked_count: lead.picked_count + 1 });
            }
            return Promise.resolve({ status: 200, message: "Status Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            const detail = error?.message ? JSON.stringify(error.message) : JSON.stringify(error);
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOS007", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async updateLmsStatus(lms_id: number, lead_id: string, policy_number: string, itms_status: string) {
        try {
            const updateDetails = Constants.MOTOR_OFFLINE_STATUS[itms_status];
            const statusData = `status_id=${updateDetails.status_id}&sub_status_id=${updateDetails.sub_status_id}&booked_source_id=offline&policy_number=${policy_number}&comment=`;
            const data = new URLSearchParams(statusData);

            const headers = {
                ...Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.HEADERS,
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            };

            const thirdPartyRequest: ThirdPartyPostDto = {
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.UPDATE_STATUS.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMS.SERVICE.UPDATE_STATUS.URL +
                    lms_id,
                body: data,
                headers,
                leadId: lead_id,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };

            const apiResponse: ILooseObject = await this.thirdPartyUtility.post2(thirdPartyRequest);
            const updateData: any = {
                lms_booked_response: apiResponse,
                status: updateDetails.status,
                stage: Constants.MOTOR_OFFLINE_STAGE.SYNCED_AT_LMS,
            };
            if (String(itms_status) === "84" || String(itms_status) === "154") {
                updateData.booked_at_lms = true;
            }
            this.motorOfflineBookingRepository.update(lead_id, updateData);
            return Promise.resolve({ status: 200, message: "Status Updated Successfully" });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            const detail = error?.message ? JSON.stringify(error.message) : JSON.stringify(error);
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOS008", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async getMotorOfflineBookingData(query: MotorOfflineDataDto) {
        try {
            const options: any = {};
            const sortOptions = { _id: -1 };
            const limit = 20;
            const page_no = query.page_no || 1;
            const skipValue = (page_no - 1) * limit;

            options.sortOptions = sortOptions;
            options.skipValue = skipValue;
            options.limit = limit;

            let projections: { [index: string]: number } = {};
            if (query.complete_data_required !== 1) {
                if (query.projections) {
                    projections = JSON.parse(query.projections);
                } else {
                    projections = { lms_id: 1, itms_ticket_id: 1, policy_number: 1, createdAt: 1 };
                }
            }
            const findCondition: {
                [key: string]: any;
            } = {};

            if (query.itms_ticket_id) findCondition.itms_ticket_id = query.itms_ticket_id;
            if (query.lms_id) findCondition.lms_id = query.lms_id;
            if (query.policy_number) findCondition.policy_number = query.policy_number;
            if (query.status) findCondition.status = query.status;

            const successResponse = await this.motorOfflineBookingRepository.find(findCondition, projections, options);

            return { data: successResponse };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            const detail = err?.message ? JSON.stringify(err.message) : JSON.stringify(err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOS012", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }
}
