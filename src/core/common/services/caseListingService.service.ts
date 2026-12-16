import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyGetDto } from "src/lib/dto/thirdParty.dto";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { Logger } from "winston";
import {
    ICaseCountData,
    ICaseCountRequest,
    ICaseListingData,
    ICaseListingRequest,
} from "../interfaces/ICaseListingService";

@Injectable()
export default class CaseListingService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    public async getRenewalsCount(data: ICaseCountData) {
        try {
            let URL = Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.BASE_URL;
            let apiName = "";
            if (data.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                URL += Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.SERVICE.MOTOR_COUNT.URL;
                apiName = Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.SERVICE.MOTOR_COUNT.API_NAME;
            } else {
                URL += Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.SERVICE.HEALTH_COUNT.URL;
                apiName = Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.SERVICE.HEALTH_COUNT.API_NAME;
            }
            const preparedData = this.prepareCountData(data);
            const thirdPartyRequest: ThirdPartyGetDto = {
                apiName,
                url: URL,
                body: preparedData,
                headers: { "Content-Type": "application/json" },
                leadId: data.channelIamId,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };

            const apiResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            if (apiResponse?.meta?.statusCode === 200 && apiResponse?.data?.totalCount) {
                return apiResponse.data.totalCount;
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "CLS003",
                    MessageConstants.INVALID_RESPONSE,
                    JSON.stringify(apiResponse),
                ),
            );
        } catch (err) {
            this.logger.error("CaseListingService ~ getRenewalHealthListingCount ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CLS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async getRenewalListing(data: ICaseListingData) {
        try {
            let URL = Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.BASE_URL;
            let apiName = "";
            if (data.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                URL += Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.SERVICE.MOTOR_LISTING.URL;
                apiName = Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.SERVICE.MOTOR_LISTING.API_NAME;
            } else {
                URL += Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.SERVICE.HEALTH_LISTING.URL;
                apiName = Constants.THIRD_PARTY_SERVICE_URL.LEAD_SERVICE.SERVICE.HEALTH_LISTING.API_NAME;
            }

            const preparedData = this.prepareListingData(data);
            const thirdPartyRequest: ThirdPartyGetDto = {
                apiName,
                url: URL,
                body: preparedData,
                headers: { "Content-Type": "application/json" },
                leadId: data.channelIamId,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };

            const apiResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            if (apiResponse.meta.statusCode === 200 && apiResponse?.data) {
                return apiResponse.data;
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "CLS006",
                    MessageConstants.INVALID_RESPONSE,
                    JSON.stringify(apiResponse),
                ),
            );
        } catch (err) {
            this.logger.error("CaseListingService ~ getRenewalListing ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CLS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareCountData(data: ICaseCountData) {
        try {
            const filters: any = {};
            if (data.policyExpiryDateRange) {
                filters.policyExpiryDateRange = data.policyExpiryDateRange;
            }
            if (data.leadsExpiryDateRange) {
                filters.leadsExpiryDateRange = data.leadsExpiryDateRange;
            }
            filters.previousPolicyNumber = data.previousPolicyNumber ?? "";
            filters.isRAP = data.isRap ?? 0;
            filters.channelIamId = data.channelIamId ?? "";
            filters.source = data.source ?? "ucd,saathi,agency,partner,enterprise";
            filters.dealerId = data.dealerId ?? "";

            const requestData: ICaseCountRequest = {
                medium: data.medium ?? Constants.subSource.POS,
                isRenewal: true,
                filters,
            };
            return requestData;
        } catch (err) {
            this.logger.error("CaseListingService ~ prepareCountData ~ err:", err);
            throw ResponseFormatter.getFormattedError("CLS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }

    private prepareListingData(data: ICaseListingData) {
        try {
            const filters: any = {};
            if (data.policyExpiryDateRange) {
                filters.policyExpiryDateRange = data.policyExpiryDateRange;
            }
            if (data.leadsExpiryDateRange) {
                filters.leadsExpiryDateRange = data.leadsExpiryDateRange;
            }
            filters.bucket = data.bucket ?? "upcoming";
            filters.previousPolicyNumber = data.previousPolicyNumber ?? "";
            filters.isRAP = data.isRap ?? 0;
            filters.channelIamId = data.channelIamId ?? "";
            filters.source = data.source ?? "ucd,saathi,agency,partner,enterprise";
            filters.dealerId = data.dealerId ?? "";

            const requestData: ICaseListingRequest = {
                medium: data.medium ?? Constants.subSource.POS,
                isRenewal: true,
                filters,
                limit: data.limit,
                projections:
                    data.projections ??
                    "renewal,customerName,mobileNumber,caseType,planType,planName,insurerId,insurerName,sumAssured,premium,policyNumber,tenure,members,isRenewalNotice",
            };
            return requestData;
        } catch (err) {
            this.logger.error("CaseListingService ~ prepareListingData ~ err:", err);
            throw ResponseFormatter.getFormattedError("CLS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }
}
