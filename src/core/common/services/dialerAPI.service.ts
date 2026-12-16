import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { Logger } from "winston";

// this service is for third party api calls to V-1 dialer
@Injectable()
export default class DialerAPIService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.SERVICE;
    private readonly securityKey = Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.SECURITY_KEY;

    public async updateLeadContact(moduleName: string, lms_id: number, mobileNumber: string, leadId = "") {
        try {
            const params = new URLSearchParams({
                source: "test",
                action: "update_lead",
                search_method: "VENDOR_LEAD_CODE",
                vendor_lead_code: String(lms_id),
                update_phone_number: "Y",
                phone_number: mobileNumber,
            });
            const url = `${this.baseUrl}${this.tpServices.UPDATE_LEAD_CONTACT.URL}?${params.toString()}`;
            const thirdPartyRequest: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: this.tpServices.UPDATE_LEAD_CONTACT.API_NAME,
                url,
                body: { lms_id: String(lms_id), mobile_no: mobileNumber },
                headers: { security_key: this.securityKey, "content-type": "application/json" },
                leadId,
                moduleName,
            };
            const response = await this.thirdPartyUtility.post2(thirdPartyRequest);
            return response;
        } catch (err) {
            this.logger.error("DialerAPIService ~ updateLeadContact ~ err:", err);
            if (err && typeof err === "object" && "code" in err && "message" in err) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "DIALER001",
                    MessageConstants.INTERNAL_ERROR,
                    err instanceof Error ? err.message : JSON.stringify(err),
                ),
            );
        }
    }
}
