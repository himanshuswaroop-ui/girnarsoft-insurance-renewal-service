import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ServiceError } from "src/decorators/service-error.decorator";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import FormData from "form-data";

@Injectable()
export default class ItmsApiV1Service {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.BASE_URL;
    private readonly headers = Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.SERVICE;
    private readonly pmsBaseUrl = Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL;
    private readonly pmsServices = Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE;

    public async findTicketDetailsViaItms(moduleName: string, filters: any, leadId = "") {
        try {
            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId,
                apiName: this.tpServices.CHECK_BY_TICKET_ID.API_NAME,
                url: this.baseUrl + this.tpServices.CHECK_BY_TICKET_ID.URL + JSON.stringify(filters),
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                headers: this.headers,
                moduleName,
            };
            await this.delay(6000);
            const itmsRecords = await this.thirdPartyUtility.get2(thirdPartyRequest);
            return Promise.resolve(itmsRecords);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSV1001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async getPolicyDetailsByPolicyNo(moduleName: string, reqParams: any, leadId = "") {
        try {
            const url =
                this.baseUrl + this.tpServices.CHECK_BY_POLICY_NO.URL + reqParams.policy_number + `&isRenewal=1`;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.CHECK_BY_POLICY_NO.API_NAME,
                headers: this.headers,
                leadId,
                url,
                moduleName,
            };

            const itmsResponse = await this.thirdPartyUtility.get2(params);
            return Promise.resolve(itmsResponse);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSV1002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async getHealthPolicyDetails(moduleName: string, item: any) {
        try {
            const filtersObject: any = {};
            if (item?.policy_number) {
                filtersObject.policyNumber = item.policy_number;
            }
            if (item?.requestedId) {
                filtersObject.ticketId = item.requestedId;
            }
            const filters = JSON.stringify(filtersObject);
            const url = this.pmsBaseUrl + this.pmsServices.HEALTH_FETCH_DETAILS.URL + "?filters=" + filters;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.pmsServices.HEALTH_FETCH_DETAILS.API_NAME,
                headers: this.headers,
                leadId: item.policy_number ? String(item.policy_number) : String(item.requestedId),
                url,
            };
            const itmsResponse = await this.thirdPartyUtility.get2(params);
            return Promise.resolve(itmsResponse);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSV1003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async updateMobileEmail(itms_ticket_id: string, reqBody: any) {
        try {
            const thirdPartyRequest = {
                leadId: itms_ticket_id,
                apiName: this.tpServices.UPDATE_MOBILE_EMAIL.API_NAME,
                url: this.baseUrl + this.tpServices.UPDATE_MOBILE_EMAIL.URL + itms_ticket_id,
                body: reqBody,
                headers: this.headers,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };
            const response = await this.thirdPartyUtility.put(thirdPartyRequest);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("ITMSV1004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @ServiceError("ITMSV1005", MessageConstants.ITMS_V1_ERRORS.CREATE_OFFLINE_POLICY_ERROR)
    public async createOfflinePolicy(requestData: any, lead_id = "") {
        const thirdPartyRequest: ThirdPartyPostDto = {
            apiName: this.tpServices.CREATE_OFFLINE_POLICY.API_NAME,
            url: this.baseUrl + this.tpServices.CREATE_OFFLINE_POLICY.URL,
            body: requestData,
            headers: this.headers,
            leadId: lead_id,
            timeout: 120000,
            thirdPartyApiLogService: this.thirdPartyApiLogService,
        };

        const apiResponse = await this.thirdPartyUtility.post2(thirdPartyRequest);
        return apiResponse;
    }

    @ServiceError("ITMSV1006", MessageConstants.ITMS_V1_ERRORS.UPLOAD_DOC_OFFLINE_POLICY_ERROR)
    public async uploadDocForOfflinePolicy(policyDoc: any, itms_request_id: number, lead_id: string) {
        const formData = new FormData();
        formData.append("file_name", policyDoc.buffer, { filename: policyDoc.originalname });
        formData.append("doc_name", "doc");
        formData.append("doc_type", "new_policy");
        formData.append("product_id", "1");
        formData.append("ticket_id", String(itms_request_id));
        formData.append("document_reuploade", "1");
        formData.append("fresh_doc", "1");

        const headers = {
            ...this.headers,
            ...formData.getHeaders(),
        };
        headers["Content-Type"] = `multipart/form-data; boundary=${formData.getBoundary()}`;
        const thirdPartyRequest: ThirdPartyPostDto = {
            apiName: this.pmsServices.BOOK_OFFLINE_POLICY.API_NAME,
            url: this.pmsBaseUrl + this.pmsServices.BOOK_OFFLINE_POLICY.URL,
            body: formData,
            headers,
            leadId: lead_id,
            timeout: 120000,
            thirdPartyApiLogService: this.thirdPartyApiLogService,
        };
        const apiResponse = await this.thirdPartyUtility.post2(thirdPartyRequest);
        return apiResponse;
    }

    private delay(ms: number) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
