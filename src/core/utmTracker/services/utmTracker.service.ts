import { Inject, Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ItmsUtilsService } from "src/core/common/services/itmsUtilsService";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { UtmTrackerRepository } from "../repositories/utmTracker.repository";
import { UtmTracker, LinkType } from "../schema/utmTracker.schema";
import moment from "moment-timezone";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { RedisCacheService } from "src/lib/redis.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { MongoClient } from "mongodb";

@Injectable()
export class UTMTrackerService {
    constructor(
        private readonly utmTrackerRepository: UtmTrackerRepository,
        private readonly itmsUtilService: ItmsUtilsService,
        public redisService: RedisCacheService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async generateUtmLink(
        link: string,
        leadId: string,
        itms_ticket_id: number,
        utm_campaign: string,
        utm_source: string,
        utm_medium: string,
        utm_custom_params: any = {},
    ) {
        try {
            let linkWithUtmParams = link;
            const isInsuranceDekhoUrl = link.includes("insurancedekho");
            if (isInsuranceDekhoUrl) {
                linkWithUtmParams = this.appendUtmParams(link, utm_campaign, utm_source, utm_medium, utm_custom_params);
            }
            // create entry in db for tracking
            const entryObjId = await this.createEntryForTracking(
                linkWithUtmParams,
                leadId,
                itms_ticket_id,
                utm_campaign,
                utm_source,
                utm_medium,
                utm_custom_params,
                isInsuranceDekhoUrl,
            );
            // generate renewal service tracking url
            const renewalServiceUrl = `${Constants.ROUTES.PUBLIC_ROUTE}${Constants.ROUTES.UTM_TRACKER.BASE_ROUTE}${Constants.ROUTES.UTM_TRACKER.REDIRECT_ROUTE}/${entryObjId}`;
            // create shoten url with url shortner service
            const shortnedUrl = await this.itmsUtilService.getShortendUrl(leadId, renewalServiceUrl);
            await this.redisService.set(entryObjId.toString(), linkWithUtmParams.toString());
            return Promise.resolve({ shortnedUrl, trackingId: entryObjId });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTS001",
                    MessageConstants.UTM_ERRORS.FAILED_UTM_GEN,
                    JSON.stringify(err),
                ),
            );
        }
    }

    private appendUtmParams(
        link: string,
        utm_campaign: string,
        utm_source: string,
        utm_medium: string,
        utm_custom_params: any,
    ) {
        const url = new URL(link);
        url.searchParams.append("utm_campaign", utm_campaign);
        url.searchParams.append("utm_source", utm_source);
        url.searchParams.append("utm_medium", utm_medium);

        for (const key in utm_custom_params) {
            if (Object.prototype.hasOwnProperty.call(utm_custom_params, key)) {
                url.searchParams.append(key, utm_custom_params[key]);
            }
        }
        return url.toString();
    }

    private async createEntryForTracking(
        link: string,
        leadId: string,
        itms_ticket_id: number,
        utm_campaign: string,
        utm_source: string,
        utm_medium: string,
        utm_custom_params: any,
        isInsuranceDekhoUrl: boolean,
    ) {
        try {
            const trackerObj: Partial<UtmTracker> = {
                link,
                utm_campaign,
                utm_source,
                utm_medium,
                custom_utm_parameters: utm_custom_params,
                link_type: isInsuranceDekhoUrl ? LinkType.ONLINE : LinkType.OFFLINE,
                lead_id: leadId,
                itms_ticket_id: itms_ticket_id,
            };

            const createdObj = await this.utmTrackerRepository.create(trackerObj);
            this.logger.debug(" UTMTrackerService ~ createdObj:", createdObj);
            return Promise.resolve(createdObj._id.toString());
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTS002",
                    MessageConstants.UTM_ERRORS.UTM_ENTRY_FAIL,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async trackUtmAndRedirect(id: string) {
        try {
            let redirectUrl: string = (await this.redisService.get(id.toString())) as string;
            this.logger.info(" UTMTrackerService ~ trackUtmAndRedirect ~ redirectUrl from cache:", { redirectUrl });
            if (ValidationUtility.isEmpty(redirectUrl)) {
                this.logger.info(` Data in cache not found for key - ${id}`);
                const doc = await this.utmTrackerRepository.findDocById(id);
                if (!doc) {
                    return Promise.reject(
                        ResponseFormatter.getFormattedError(
                            "UTS004",
                            MessageConstants.UTM_ERRORS.UTM_DOC_NOT_FOUND,
                            JSON.stringify(doc),
                        ),
                    );
                }
                redirectUrl = doc.link;
            }
            // Update the document asynchronously
            this.updateDocumentAsync(id);

            return Promise.resolve(redirectUrl);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTS003",
                    MessageConstants.UTM_ERRORS.UTM_TRACK_FAIL,
                    JSON.stringify(err),
                ),
            );
        }
    }

    private async updateDocumentAsync(id: string) {
        try {
            await this.utmTrackerRepository.findDocByIdAndUpdate(id, {
                $set: { latest_click_at: moment().format("YYYY-MM-DD hh:mm:ss") },
                $inc: { total_clicks: 1 },
            });
            this.logger.debug(" UTMTrackerService ~ updateDocumentAsync ~ success:");
        } catch (err) {
            this.logger.error(" UTMTrackerService ~ updateDocumentAsync ~ err:", err);
        }
    }
}
