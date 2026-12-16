import { Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { StringUtility } from "src/lib/stringUtility.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { MotorLeadDto } from "../dto/motorLead.dto";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";

@Injectable()
export class MotorLeadPosService {
    constructor(
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly thirdPartyApiLog: ThirdPartyApiLogService,
        private readonly encryptionService: EncryptionService,
    ) {}

    async processLeadForPos(data: MotorLeadDto) {
        try {
            const preparedData = await this.preparePosData(data);
            const posApiResponse = await this.sendToPos(preparedData);
            return Promise.resolve(posApiResponse);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.resolve(error);
            }
            return Promise.resolve(
                ResponseFormatter.getFormattedError("MLPOS001", MessageConstants.FAILED_AT_TOKEN_POS, detail),
            );
        }
    }

    private async preparePosData(leadData: MotorLeadDto) {
        try {
            const resultObject = { ...leadData };
            resultObject.lead_id = leadData.lmw_mongo_id;
            resultObject.request_id = leadData.itms_ticket_id;
            if (resultObject.customer_name && !resultObject.customer_first_name) {
                const customerName = StringUtility.getName(leadData.customer_name);
                resultObject.customer_first_name = customerName.firstName;
                resultObject.customer_last_name = customerName.lastName;
            }
            resultObject.source_id = leadData.source_id ? leadData.source_id : 1;
            resultObject.sub_source_id = leadData.sub_source_id ? leadData.sub_source_id : 1;
            return resultObject;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLPOS002", MessageConstants.FAILED_PREPARE_DATA, detail),
            );
        }
    }

    private async sendToPos(posData: MotorLeadDto) {
        try {
            const requestParams: ThirdPartyPostDto = {
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.POS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.POS_SERVICE.SERVICE.ADD_UPDATE_LEADS.URL,
                body: posData,
                leadId: String(posData.itms_ticket_id),
                thirdPartyApiLogService: this.thirdPartyApiLog,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.POS_SERVICE.SERVICE.ADD_UPDATE_LEADS.API_NAME,
            };

            const apiResponse = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(apiResponse);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            return Promise.resolve(detail);
        }
    }
}
