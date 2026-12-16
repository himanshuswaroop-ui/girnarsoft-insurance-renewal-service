import { Inject, Injectable } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { Constants } from "src/config/constants/constants";
import { UTMTrackerService } from "src/core/utmTracker/services/utmTracker.service";

@Injectable()
export class B2bMotorRenewalGetOnlineLinkService {
    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly utmTrackerService: UTMTrackerService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getOnlineLink(itmsTicketId: number) {
        try {
            const leads = await this.motorLeadRepository.find(
                { itms_ticket_id: itmsTicketId },
                null,
                { _id: -1 },
                0,
                1,
            );
            const lead = leads && leads.length > 0 ? leads[0] : null;
            if (!lead) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("B2BMLS002", MessageConstants.NO_DATA_FOUND, "Lead not found"),
                );
            }

            if (
                lead.b2bCustomerLink &&
                !ValidationUtility.isEmpty(lead.b2bCustomerLink) &&
                lead.b2bCustomerLink.trim() !== ""
            ) {
                return Promise.resolve({
                    b2bcustomerLink: lead.b2bCustomerLink,
                    isDealerEmailSameAsProposer: lead.isDealerEmailSameAsProposer || false,
                    isDealerMobileSameAsProposer: lead.isDealerMobileSameAsProposer || false,
                });
            }

            if (!lead.lmw_mongo_id || ValidationUtility.isEmpty(lead.lmw_mongo_id)) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "B2BMLS004",
                        MessageConstants.INVALID_REQUEST,
                        "Lead missing lmw_mongo_id",
                    ),
                );
            }

            if (!lead.vehicle_category || ValidationUtility.isEmpty(lead.vehicle_category)) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError(
                        "B2BMLS005",
                        MessageConstants.INVALID_REQUEST,
                        "Lead missing vehicle_category",
                    ),
                );
            }

            const renewalLink = `${Constants.B2C_FRONTEND_BASE_URL}${lead.vehicle_category}-insurance/quotes?request=${lead.lmw_mongo_id}${Constants.B2C_SINGLE_CLICK_URL.DISABLE_SINGLE_CLICK}`;

            const utm_campaign = Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_motor_cx_payment_online;
            const utm_source = Constants.UTM_PARAM_CONFIG.utm_source.lms;
            const utm_medium = Constants.UTM_PARAM_CONFIG.utm_medium.b2b_cc_nudge_lms;

            // Generate UTM link and shortened URL
            const shortendTrackingData = await this.utmTrackerService.generateUtmLink(
                renewalLink,
                lead.lmw_mongo_id,
                lead.itms_ticket_id,
                utm_campaign,
                utm_source,
                utm_medium,
            );

            const shortLinkWithUtmParams = shortendTrackingData.shortnedUrl;

            // Save the shortened URL as b2bCustomerLink in motor leads
            await this.motorLeadRepository.updateById(lead._id, {
                b2bCustomerLink: shortLinkWithUtmParams,
            });

            // Return the link
            return Promise.resolve({
                b2bcustomerLink: shortLinkWithUtmParams,
                isDealerEmailSameAsProposer: lead.isDealerEmailSameAsProposer || false,
                isDealerMobileSameAsProposer: lead.isDealerMobileSameAsProposer || false,
            });
        } catch (err) {
            this.logger.error("B2bMotorRenewalGetOnlineLinkService ~ getOnlineLink ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("B2BMLS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
