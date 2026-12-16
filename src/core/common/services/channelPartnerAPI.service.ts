import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { IDealerDetailsV3Request, IDealerDetailsV3RequestWithEither } from "../interfaces/ICpsService";

@Injectable()
export class ChannelPartnerAPIService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.CPS_SERVICE.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.CPS_SERVICE.SERVICE;

    // ! Deprecated Do not use this anymore. Use getDealerDetailsV3 instead.
    async getDealerDetailsByDealerId(dealer_id: number | string) {
        try {
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                url: this.baseUrl + this.tpServices.DEALER_DETAILS.URL + "?dealer_id=" + dealer_id,
                apiName: this.tpServices.DEALER_DETAILS.API_NAME,
                leadId: String(dealer_id),
            };
            const dealerDetails = await this.thirdPartyUtility.get2(params);

            if (!dealerDetails?.data || !dealerDetails?.data[0]) {
                throw ResponseFormatter.getFormattedError("DIS1001", "Failed at fetching Dealer details");
            }

            return Promise.resolve(dealerDetails?.data[0]);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DIS002", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    // ! Deprecated Do not use this anymore. Use getDealerDetailsV3 instead.
    async getDealerDetailsByDealerIdV2(
        dealerId: string,
        leadId: number,
        getAgentMapping?: boolean,
        requestMedium?: string,
    ) {
        try {
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                url:
                    this.baseUrl +
                    this.tpServices.DEALER_DETAILS_V2.URL +
                    "?dealer_id=" +
                    dealerId +
                    "&getAgentMapping=" +
                    getAgentMapping +
                    "&request_medium=" +
                    requestMedium,
                apiName: this.tpServices.DEALER_DETAILS_V2.API_NAME,
                leadId: String(leadId),
            };
            const dealerDetails = await this.thirdPartyUtility.get2(params);

            if (!dealerDetails?.data || !dealerDetails?.data[0]) {
                throw ResponseFormatter.getFormattedError("DIS003", "Failed at fetching Dealer details");
            }

            return Promise.resolve(dealerDetails?.data[0]);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DIS002", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async getDealerDetailsV3(
        moduleName: string,
        requestData: IDealerDetailsV3RequestWithEither,
        uniq_identifier?: string,
    ) {
        try {
            const requestParams: IDealerDetailsV3Request = {};
            if (requestData.gcd_code) {
                requestParams.gcd_code = requestData.gcd_code;
            }
            if (requestData.iam_uuid) {
                requestParams.iam_uuid = requestData.iam_uuid;
            }
            if (requestData.dealer_id) {
                requestParams.dealer_id = requestData.dealer_id;
            }
            if (requestData.getAgentMapping) {
                requestParams.getAgentMapping = requestData.getAgentMapping;
            }
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                url: this.baseUrl + this.tpServices.DEALER_DETAILS_V3.URL,
                apiName: this.tpServices.DEALER_DETAILS_V3.API_NAME,
                leadId: uniq_identifier,
                moduleName: moduleName,
                body: requestParams,
            };
            const dealerDetails = await this.thirdPartyUtility.get2(params);

            if (!dealerDetails?.data || !dealerDetails?.data[0]) {
                throw ResponseFormatter.getFormattedError("DIS005", "Failed at fetching Dealer details");
            }
            return Promise.resolve(dealerDetails?.data[0]);
        } catch (err) {
            const detail = JSON.stringify(err) === "{}" ? JSON.stringify(err.message) : JSON.stringify(err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DIS004", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async getProductIdMapping(): Promise<any[]> {
        try {
            const sfaConfig = Constants.THIRD_PARTY_SERVICE_URL.SFA_SERVICE;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                url: sfaConfig.BASE_URL + sfaConfig.SERVICE.GET_PRODUCT_MAPPING.URL,
                apiName: sfaConfig.SERVICE.GET_PRODUCT_MAPPING.API_NAME,
                leadId: "sfa-product-mapping",
            };
            const response = await this.thirdPartyUtility.get2(params);
            return response?.data || [];
        } catch (error: any) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SFA001", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }
}
