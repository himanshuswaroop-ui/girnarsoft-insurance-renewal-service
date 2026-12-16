import { Inject, Injectable } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import ItmsApiV1Service from "src/core/common/services/itmsV1ApiService";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import { IPmsMotorPolicyListResponse } from "src/core/common/interfaces/IItmsPmsAPI.interface";

@Injectable()
export class MotorLeadITMSService {
    constructor(
        private thirdPartyAPILogService: ThirdPartyApiLogService,
        private thirdPartyUtility: ThirdPartyUtility,
        private readonly itmsV1Service: ItmsApiV1Service,
        private itmsPmsApiService: ItmsPmsAPIService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async fetchRecordsFromITMS(registrationNumber: string, itms_ticket_id: string) {
        try {
            const requestData = { registrationNumber: registrationNumber, isRenewal: 1 };
            // const itmsRecords = await this.itmsV1Service.findTicketDetailsViaItms(Constants.MODULE_NAMES.MOTOR_LEAD, requestData, itms_ticket_id);
            // if (itmsRecords?.tickets?.length) {
            //     return Promise.resolve(itmsRecords.tickets);
            // }
            const itmsRecords: IPmsMotorPolicyListResponse[] = await this.itmsPmsApiService.getMotorPolicylist(
                Constants.MODULE_NAMES.MOTOR_LEAD,
                requestData,
                itms_ticket_id,
            );

            if (itmsRecords?.length) {
                return Promise.resolve(itmsRecords);
            }
            return Promise.resolve([]);
        } catch (error) {
            this.logger.error("MotorLeadITMSService ~ fetchRecordsFromITMS ~ error:", error);
            return Promise.resolve([]);
        }
    }

    async updateMobileInITMS(itms_ticket_id: string, updatedCommData: any) {
        try {
            const reqBody: any = {
                ticketForm: {},
            };
            if (updatedCommData.mobileNumberEncrypted && updatedCommData.mobileDecrypted) {
                reqBody.ticketForm.mobile = updatedCommData.mobileNumberEncrypted;
            }
            if (updatedCommData.emailEncrypted && updatedCommData.emailDecrypted) {
                reqBody.ticketForm.email = updatedCommData.emailEncrypted;
            }
            if (!reqBody.ticketForm.mobile && !reqBody.ticketForm.email) {
                return true;
            }
            const thirdPartyRequest = {
                leadId: itms_ticket_id,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.SERVICE.UPDATE_MOBILE_EMAIL.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.SERVICE.UPDATE_MOBILE_EMAIL.URL +
                    itms_ticket_id,
                body: reqBody,
                headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                thirdPartyApiLogService: this.thirdPartyAPILogService,
            };
            const response = await this.thirdPartyUtility.put(thirdPartyRequest);
            return response;
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLITMS001", MessageConstants.ERROR_UPDATE_DETAILS_IN_ITMS, detail),
            );
        }
    }
}
