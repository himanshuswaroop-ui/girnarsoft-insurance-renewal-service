import { Injectable, Inject } from "@nestjs/common";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IMotorMaskedPolicyDoc } from "../interfaces/motorLead.interface";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { PolicyReaderAPI } from "src/core/common/services/policyReaderAPI.service";
import { Constants } from "src/config/constants/constants";
import { unlink } from "fs/promises";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { MotorLeadDto } from "../dto/motorLead.dto";
import { IUlmsLeadRequest, IUlmsLeadResponse } from "src/core/common/interfaces/IUlms.interface";
import { UlmsService } from "src/core/common/services/ulms.service";

@Injectable()
export class MotorLeadUlmsService {
    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly s3UtilityService: S3UtilityService,
        private readonly policyReaderAPI: PolicyReaderAPI,
        private readonly ulmsService: UlmsService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async processLeadForUlms(motorLead: MotorLeadDto): Promise<IUlmsLeadResponse> {
        try {
            const preparedData: IUlmsLeadRequest = await this.prepareUlmsData(motorLead);
            const pushToUlms: IUlmsLeadResponse = await this.ulmsService.createLeadInUlms(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                String(motorLead.itms_ticket_id),
                preparedData,
            );
            return Promise.resolve(pushToUlms);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMS007", MessageConstants.ULMS_API_FAILED, detail),
            );
        }
    }

    private async prepareUlmsData(motorLead: MotorLeadDto): Promise<IUlmsLeadRequest> {
        try {
            let mobileNumber = "9999999999";
            if (motorLead.mobile_number_decrypted) {
                if (!isNaN(Number(motorLead.mobile_number_decrypted))) {
                    // Convert to string and take last 10 digits
                    mobileNumber = String(motorLead.mobile_number_decrypted).slice(-10);
                }
            }
            const resultObject: IUlmsLeadRequest = {
                product: Constants.PRODUCT_TYPE_MAPPING.motor,
                business: Constants.businessSource.B2B,
                request_id: Number(motorLead.itms_ticket_id),
                visit_id: motorLead.lmw_mongo_id,
                mobile_number: String(mobileNumber),
                customer_name: motorLead.customer_name,
                customer_email: motorLead.customer_email_decrypted,
                customer_type: motorLead.customer_type || "I",
                registration_number: motorLead.registration_number,
                central_make_id: motorLead.central_make_id ? Number(motorLead.central_make_id) : 0,
                central_model_id: motorLead.central_model_id ? Number(motorLead.central_model_id) : 0,
                central_version_id: motorLead.central_version_id,
                manufacturing_date: motorLead.manufacturing_date,
                registration_date: motorLead.registration_date,
                vehicle_category: motorLead.vehicle_category,
                fuel_type: motorLead.fuel_type,
                cc: motorLead.cc ? Number(motorLead.cc) : 0,
                rto_code: motorLead.rto_code,
                rto_city_id: motorLead?.rto_city_id ? Number(motorLead.rto_city_id) : 0,
                rto_city_name: motorLead.rto_city_name,
                previous_insurer_id: motorLead.previous_insurer_id,
                policy_start_date: motorLead.policy_start_date,
                policy_end_date: motorLead.policy_end_date,
                seats: motorLead.seats || 0,
                tp_policy_start_date: motorLead.tp_policy_start_date,
                tp_policy_end_date: motorLead.tp_policy_end_date,
                od_policy_start_date: motorLead.od_policy_start_date,
                od_policy_end_date: motorLead.od_policy_end_date,
                policy_type: motorLead?.renewal_policy_type || motorLead.prev_policy_type,
                previous_policy_type: motorLead.prev_policy_type,
                prev_idv: motorLead.prev_idv,
                pyp_start_date: motorLead.pyp_start_date,
                pyp_end_date: motorLead.pyp_end_date,
                previous_insurer_name: motorLead.previous_insurer_name,
                prev_premium: motorLead.prev_premium,
                business_type: "Rollover",
                central_make_name: motorLead.central_make_name,
                central_model_name: motorLead.central_model_name,
                central_version_name: motorLead.central_version_name,
                source: motorLead.source,
                sub_source: motorLead.sub_source,
                medium: Constants.requestMedium.ITMS,
                dealer_id: motorLead.dealer_id,
                is_rb_request: motorLead.isRbRequest ? Number(motorLead.isRbRequest) : 0,
                renewLead: true,
            };
            return Promise.resolve(resultObject);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLLMS008", MessageConstants.FAILED_PREPARE_DATA, detail),
            );
        }
    }

    async getMaskedPypDoc(lmwMongoId: string) {
        try {
            const returnResponse = {
                maskedPolicySignedDocLink: "",
            };
            const queryCondition = { lmw_mongo_id: lmwMongoId };
            const queryProjections = { policy_doc_link: 1, masked_policy_doc_link: 1, itms_ticket_id: 1 };
            let pypDocData = await this.motorLeadRepository.find(queryCondition, queryProjections);
            pypDocData = pypDocData[0];

            if (!pypDocData?.masked_policy_doc_link) {
                //mask policy doc
                const maskedPolicyDocResponse = await this.getMaskedPolicyDocLink(pypDocData);
                if (maskedPolicyDocResponse?.maskedPolicyDocLink) {
                    pypDocData.masked_policy_doc_link = maskedPolicyDocResponse.maskedPolicyDocLink;
                    const updateObject = { masked_policy_doc_link: pypDocData.masked_policy_doc_link };
                    this.motorLeadRepository.updateById(pypDocData._id, updateObject);
                }
            }

            if (pypDocData?.masked_policy_doc_link) {
                const signedUrlInputObj = this.getSignedUrlInputObject(pypDocData?.masked_policy_doc_link);
                const policyDocSignedUrl = await this.s3UtilityService.getSignedUrl(signedUrlInputObj, null, true);
                returnResponse.maskedPolicySignedDocLink = policyDocSignedUrl;
            }

            return returnResponse;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLUS002", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    private async getMaskedPolicyDocLink(leadData: IMotorMaskedPolicyDoc) {
        const returnResponse = {
            maskedPolicyDocLink: "",
        };
        try {
            const signedUrlInputObj = this.getSignedUrlInputObject(leadData.policy_doc_link);
            const policyDocSignedUrl = await this.s3UtilityService.getSignedUrl(signedUrlInputObj);

            const { filePath, fileName } = await this.policyReaderAPI.getMaskedPolicyDocWithPost(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                { policy_url: policyDocSignedUrl },
                String(leadData.itms_ticket_id),
            );
            const s3Data = await this.s3UtilityService.uploadToS3(
                {
                    key: `${Constants.POLICY_DOC_S3_PARENT_FOLDER}/maskedPolicies/${fileName}`,
                    bucketName: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLBucket,
                },
                filePath,
            );
            unlink(filePath).catch((err) => {
                this.logger.error(" ~ MotorLeadUlmsService ~ getMaskedPolicyDoc ~ unliink : err:", err);
            });
            returnResponse.maskedPolicyDocLink = s3Data?.Location;
            return Promise.resolve(returnResponse);
        } catch (error) {
            return Promise.resolve(returnResponse);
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
}
