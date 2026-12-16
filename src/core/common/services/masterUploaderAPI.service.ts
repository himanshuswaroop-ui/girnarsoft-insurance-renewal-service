import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { IMasterUploaderPayload } from "../interfaces/IMasterUploaderApiService.interface";

@Injectable()
export class MasterUploaderAPIService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    private readonly baseUrl = Constants.THIRD_PARTY_SERVICE_URL.MASTER_UPLOADER.BASE_URL;
    private readonly tpServices = Constants.THIRD_PARTY_SERVICE_URL.MASTER_UPLOADER.SERVICE;

    async createLifePersistencyIntegrationDoc(body: IMasterUploaderPayload, leadId: string, moduleName: string) {
        try {
            const requestParams: ThirdPartyPostDto = {
                apiName: this.tpServices.CREATE_LIFE_PERSISTENCY_INTEGRATION_DOC.API_NAME,
                url: this.baseUrl + this.tpServices.CREATE_LIFE_PERSISTENCY_INTEGRATION_DOC.URL,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                body: body,
                leadId: leadId,
                moduleName: moduleName,
            };
            const response = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MUP001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
