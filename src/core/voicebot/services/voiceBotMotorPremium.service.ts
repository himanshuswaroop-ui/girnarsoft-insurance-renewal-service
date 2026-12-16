import { Inject, Injectable } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { GetMotorLeadPremiumDto } from "../dto/voicebot.dto";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { MotorQuotesMiddlewareService } from "src/core/common/services/motorQuotesMiddlewareService";
import { Constants } from "src/config/constants/constants";
import { ValidationUtility } from "src/lib/validationUtility.lib";

@Injectable()
export class VoiceBotMotorLeadService {
    constructor(
        private readonly motorLmwApiService: MotorLmwApiService,
        private readonly motorQuoteMiddlewareService: MotorQuotesMiddlewareService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getMotorLeadPremium(reqData: GetMotorLeadPremiumDto) {
        try {
            const reqMedium = reqData.businessSource === Constants.businessSource.B2B ? "POS" : "INSURANCE-DEKHO";
            const leadDetails = await this.motorLmwApiService.getMotorLeadDetails(
                Constants.MODULE_NAMES.VOICEBOT,
                reqData.leadId,
                reqMedium,
            );
            // this.logger.debug(" VoiceBotMotorLeadService ~ getMotorLeadPremium ~ leadDetails:", leadDetails);
            if (ValidationUtility.isEmpty(leadDetails)) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("VBMLS001", MessageConstants.LMW_FAILED_RESPONSE),
                );
            }
            const [claimTakenResponse, claimNotTakenResponse] = await Promise.allSettled([
                this.motorQuoteMiddlewareService.getRenewalQuoteOnly(
                    Constants.MODULE_NAMES.VOICEBOT,
                    leadDetails,
                    reqData.leadId,
                    true,
                    reqMedium,
                ),
                this.motorQuoteMiddlewareService.getRenewalQuoteOnly(
                    Constants.MODULE_NAMES.VOICEBOT,
                    leadDetails,
                    reqData.leadId,
                    false,
                    reqMedium,
                ),
            ]);
            const premiumResponse = {
                claimTakenPremium: "",
                claimNotTakenPremium: "",
            };
            this.logger.debug(" VoiceBotMotorLeadService ~ getMotorLeadPremium ~ claimTakenResponse.status:", {
                claimTakenResponseStatus: claimTakenResponse.status,
            });
            if (claimTakenResponse.status === "fulfilled") {
                premiumResponse.claimTakenPremium = claimTakenResponse?.value[0]?.finalPremium
                    ? claimTakenResponse?.value[0]?.finalPremium
                    : "";
            }
            this.logger.debug(" VoiceBotMotorLeadService ~ getMotorLeadPremium ~ claimNotTakenResponse.status:", {
                claimNotTakenResponseStatus: claimNotTakenResponse.status,
            });
            if (claimNotTakenResponse.status === "fulfilled") {
                premiumResponse.claimNotTakenPremium = claimNotTakenResponse?.value[0]?.finalPremium
                    ? claimNotTakenResponse?.value[0]?.finalPremium
                    : "";
            }
            this.logger.debug(" VoiceBotMotorLeadService ~ getMotorLeadPremium ~ premiumResponse:", premiumResponse);
            return Promise.resolve({
                status: 200,
                premiumResponse,
            });
        } catch (err) {
            this.logger.error(" VoiceBotMotorLeadService ~ getMotorLeadPremium ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VBMLS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
