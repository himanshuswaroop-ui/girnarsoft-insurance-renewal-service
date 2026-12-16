import { Injectable } from "@nestjs/common";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { UtmTrackerRepository } from "../repositories/utmTracker.repository";
import moment from "moment-timezone";
import { Constants } from "src/config/constants/constants";
import { BusinessType } from "../dto/utmTracker.dto";

@Injectable()
export class B2BMotorRenewalPaymentDetailsService {
    constructor(private utmTrackerRepository: UtmTrackerRepository) {}

    public async getPaymentDetailsForB2BMotorRenewal(
        itmsTicketId: number,
        businessType?: BusinessType,
        utmCampaign?: string,
    ) {
        try {
            let finalUtmCampaign: string;

            // If utm_campaign is explicitly provided, use it; otherwise derive from businessType
            if (utmCampaign) {
                finalUtmCampaign = utmCampaign;
            } else if (businessType === BusinessType.B2B) {
                finalUtmCampaign = Constants.UTM_PARAM_CONFIG.utm_campaign.b2b_health_bitly_payment;
            } else if (businessType === BusinessType.B2C) {
                finalUtmCampaign = Constants.UTM_PARAM_CONFIG.utm_campaign.b2c_health_bitly_payment;
            } else {
                finalUtmCampaign = Constants.UTM_PARAM_CONFIG.utm_campaign.customer_bitly_link;
            }

            const findCondition = {
                itms_ticket_id: itmsTicketId,
                utm_campaign: finalUtmCampaign,
            };
            const options = {
                sortOptions: { _id: -1 },
            };
            const utmData = await this.utmTrackerRepository.find(findCondition, {}, options);
            if (!utmData || utmData.length === 0) {
                return {
                    status: 200,
                    message: "Payment Details Fetched Successfully",
                    data: { last_payment_link_clicked: null, total_clicks: 0 },
                };
            }
            let totalClickCounts = 0;
            let latestClickTime = null;
            utmData.forEach((data) => {
                totalClickCounts += data?.total_clicks ? data.total_clicks : 0;
                const clickTime = data?.latest_click_at ? moment(data.latest_click_at).valueOf() : null;
                if (clickTime !== null && (latestClickTime === null || clickTime > latestClickTime)) {
                    latestClickTime = clickTime;
                }
            });

            const response = {
                last_payment_link_clicked: latestClickTime
                    ? moment(latestClickTime).format("YYYY-MM-DD HH:mm:ss")
                    : null,
                total_clicks: totalClickCounts,
            };

            return {
                status: 200,
                message: "Payment Details Fetched Successfully",
                data: response,
            };
        } catch (err) {
            console.log("error", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "B2BMRPDS001",
                    MessageConstants.ERROR_IN_GETTING_PAYMENT_DETAILS,
                    JSON.stringify(err),
                ),
            );
        }
    }
}
