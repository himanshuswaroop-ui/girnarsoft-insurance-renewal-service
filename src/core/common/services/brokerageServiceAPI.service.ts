import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { Logger } from "winston";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { IGetVersionIdApi, ICheckInsurerIntegration } from "../interfaces/IBrokerageServiceApi.interface";

@Injectable()
export class BrokerageServiceAPIService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE;

    public async getCentralVersionId(reqParams: IGetVersionIdApi, leadId = "") {
        try {
            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId: leadId,
                url: this.baseUrl + this.tpServices.VERSION_DETAILS.URL,
                body: reqParams,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.VERSION_DETAILS.API_NAME,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };

            const getCentralVersionIdResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            this.logger.debug("brokerageSerrvice ~ getCentralVersionId response:", { getCentralVersionIdResponse });
            return Promise.resolve(getCentralVersionIdResponse);
        } catch (err) {
            this.logger.error("brokerageSerrvice ~ getCentralVersionId ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BSA001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async getRenewalPolicyData(moduleName: string, reqParams: { registrationNumber: string }, leadId = "") {
        try {
            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId: leadId,
                url: this.baseUrl + this.tpServices.RENEWAL_POLICY_DATA.URL,
                body: reqParams,
                apiName: this.tpServices.RENEWAL_POLICY_DATA.API_NAME,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                moduleName,
            };

            const getRenewalPolicyDataResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            this.logger.debug("brokerageSerrvice ~ getRenewalPolicyData response:", { getRenewalPolicyDataResponse });
            if (getRenewalPolicyDataResponse?.data?.totalRecords > 0) {
                return Promise.resolve(getRenewalPolicyDataResponse.data.data);
            }
            throw ResponseFormatter.getFormattedError("BSA003", MessageConstants.NO_POLICY_DATA_FOUND);
        } catch (err) {
            this.logger.error("brokerageSerrvice ~ getRenewalDocUrl ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BSA002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async checkInsurerIntegration(
        reqParams: ICheckInsurerIntegration,
        leadId = "",
        moduleName: string,
    ): Promise<boolean> {
        try {
            const mappedVehicleType = Constants.VEHICLE_TYPE_MAPPINGS[`${reqParams.vehicleType}`];
            const filters = `?vehicleType=${mappedVehicleType}&insurerId=${reqParams.previousInsurerId}`;
            const url = this.baseUrl + this.tpServices.ENABLED_INSURERS.URL + filters;

            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId: leadId,
                url: url,
                moduleName: moduleName,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.ENABLED_INSURERS.API_NAME,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };

            const enabledInsurerResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            this.logger.debug("brokerageService ~ checkInsurerIntegration response:", { enabledInsurerResponse });

            const enabledInsurers = enabledInsurerResponse?.data[mappedVehicleType];
            const isIntegrated = enabledInsurers && enabledInsurers[`${reqParams.previousInsurerId}`] ? true : false;

            return Promise.resolve(isIntegrated);
        } catch (err) {
            this.logger.error("brokerageService ~ checkInsurerIntegration ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("BSA002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
