import { Body, Controller, Get, Param, Post, Query, Res } from "@nestjs/common";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { B2BMotorRenewalPaymentDetailsReqDto, UtmRedirectReqDto, UtmTrackerRequestDto } from "./dto/utmTracker.dto";
import { UTMTrackerService } from "./services/utmTracker.service";
import { Response } from "express";
import { B2BMotorRenewalPaymentDetailsService } from "./services/b2bMotorRenewalPaymentDetails.service";
import { UtmUrlShortUpdateService } from "./services/utmUrlShortUpdate.service";

@Controller("/utm-tracker/v1")
export class UtmTrackerController {
    constructor(
        private readonly utmTrackerService: UTMTrackerService,
        private readonly b2bMotorRenewalPaymentDetailsService: B2BMotorRenewalPaymentDetailsService,
        private readonly utmUrlShortUpdateService: UtmUrlShortUpdateService,
    ) {}

    @Post("/trackingUrl")
    async generateTrackingUrl(@Body() reqBody: UtmTrackerRequestDto) {
        try {
            const {
                link,
                leadId,
                itms_ticket_id = 0,
                utm_campaign,
                utm_source,
                utm_medium,
                utm_custom_params,
            } = reqBody;
            const shortendTrackingData = await this.utmTrackerService.generateUtmLink(
                link,
                leadId,
                itms_ticket_id,
                utm_campaign,
                utm_source,
                utm_medium,
                utm_custom_params,
            );
            return Promise.resolve({ status: "success", data: shortendTrackingData });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTC001",
                    MessageConstants.UTM_ERRORS.FAILED_UTM_GEN,
                    JSON.stringify(error),
                ),
            );
        }
    }

    @Get("/redirect/:id")
    async trackAndRedirect(@Param() params: UtmRedirectReqDto, @Res() res: Response) {
        try {
            const redirectUrl = await this.utmTrackerService.trackUtmAndRedirect(params.id);
            return res.redirect(redirectUrl);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTC002",
                    MessageConstants.UTM_ERRORS.UTM_TRACK_FAIL,
                    JSON.stringify(error),
                ),
            );
        }
    }

    /*
    @description - API to get utm details using ITMS ticket ID
    */
    @Get("/get-renewal-utm-details-by-ticket")
    async getPaymentDetailsForB2BMotorRenewal(@Query() params: B2BMotorRenewalPaymentDetailsReqDto) {
        try {
            // If utm_campaign is provided, fetch data for both custom and default campaigns
            if (params.utm_campaign) {
                const [customCampaignResult, defaultCampaignResult] = await Promise.all([
                    this.b2bMotorRenewalPaymentDetailsService.getPaymentDetailsForB2BMotorRenewal(
                        params.itms_ticket_id,
                        params.business_type,
                        params.utm_campaign,
                    ),
                    this.b2bMotorRenewalPaymentDetailsService.getPaymentDetailsForB2BMotorRenewal(
                        params.itms_ticket_id,
                        params.business_type,
                    ),
                ]);

                // Extract data from both results
                const customData = customCampaignResult.data || {
                    last_payment_link_clicked: null,
                    total_clicks: 0,
                };
                const defaultData = defaultCampaignResult.data || {
                    last_payment_link_clicked: null,
                    total_clicks: 0,
                };

                // Merge the results
                const mergedResult = {
                    last_payment_link_clicked: defaultData.last_payment_link_clicked,
                    total_clicks: defaultData.total_clicks || 0,
                    last_online_link_clicked: customData.last_payment_link_clicked,
                    total_online_link_clicks: customData.total_clicks || 0,
                };

                return {
                    status: 200,
                    message: "Payment Details Fetched Successfully",
                    data: mergedResult,
                };
            }

            // Default behavior when utm_campaign is not provided
            return this.b2bMotorRenewalPaymentDetailsService.getPaymentDetailsForB2BMotorRenewal(
                params.itms_ticket_id,
                params.business_type,
            );
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTC003",
                    MessageConstants.ERROR_IN_GETTING_PAYMENT_DETAILS,
                    JSON.stringify(error),
                ),
            );
        }
    }

    /*
    @description - API to update url, this is temporary api to update url with new url
    */
    @Get("/updateUrl")
    async updateUrl(@Query("limit") limit: string) {
        try {
            const updatedUrl = await this.utmUrlShortUpdateService.updateUrl(limit);
            return Promise.resolve({ status: "success", data: updatedUrl });
        } catch (error) {
            console.log(error);
            return Promise.reject(error);
        }
    }
}
