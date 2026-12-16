import { Inject, Injectable } from "@nestjs/common";
import { IGetActionLinkPosQuery, IGetActionLinkB2CQuery } from "../interfaces/singleClick.interface";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { IfmServiceApi } from "src/core/common/services/ifmServiceApi";
import moment = require("moment-timezone");
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";

@Injectable()
export class SingleClickService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private configRepository: ConfigRepository,
        private ifmServiceApi: IfmServiceApi,
    ) {}

    async getPosMotorActionLink(query: IGetActionLinkPosQuery) {
        try {
            const vehicleType = query?.vehicleType;
            const isBitlyUrl = query?.bitlyUrl;
            const reqMedium = query?.reqMedium;
            const baseUrl = reqMedium === "POS" ? Constants?.POS_URL : Constants?.POS_APP_URL;
            const successResponse = {
                message: "Success",
                action_link: baseUrl + Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK,
            };
            const prevNcb: number = query?.prevNcb;

            if (vehicleType === Constants?.VEHICLE_TYPE?.PCV || vehicleType === Constants?.VEHICLE_TYPE?.GCV) {
                if (Number(isBitlyUrl)) {
                    const leadId = query?.lmwLeadId;
                    const leadDetails = await this.getLeadDetails(leadId, reqMedium);
                    successResponse.action_link = leadDetails?.lead?.bitly_url;
                    return successResponse;
                }

                successResponse.action_link = baseUrl + Constants.POS_CASE_LISTING_LINK;
                return successResponse;
            } else {
                const leadId = query?.lmwLeadId;
                const leadDetails = await this.getLeadDetails(leadId, reqMedium);
                const isRenewalPolicyThirdParty = leadDetails?.lead?.policy_type === Constants.POLICY_TYPE_CONSTANTS.third_party;

                if (isRenewalPolicyThirdParty) {
                    // Default TP behaviour -> quotes listing page.
                    successResponse.action_link = baseUrl + Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK;

                    // TP automation is enabled only for whitelisted dealers.
                    const isTpAutomationDealer = await this.isTpAutomationDealer(leadDetails?.lead?.dealer_id);

                    if (isTpAutomationDealer) {
                        const tpAutomationRules = await this.getTpAutomationRules(query, leadDetails, leadId);
                        const highestPointInsurerId = this.ifmServiceApi.getHighestPointInsurerId(tpAutomationRules);

                        // Only fall into the integrated flow when the rules API returns a highest-point insurer.
                        if (highestPointInsurerId) {
                            // For TP automation the highest-point insurer (not the previous insurer) drives the
                            // integrated check and the FW/TW action link. All downstream reads go through
                            // leadDetails.lead.previous_insurer_id, so overriding it here keeps the whole chain consistent.
                            //leadDetails.lead.previous_insurer_id = highestPointInsurerId;
                            

                            const tpActionLink = await this.getPosMotorNonTpOrTpActionLink(
                                query,
                                leadDetails,
                                baseUrl,
                                vehicleType,
                                leadId,
                                isBitlyUrl,
                                isRenewalPolicyThirdParty,
                                highestPointInsurerId
                            );

                            successResponse.action_link = tpActionLink.actionLink;

                            if (tpActionLink.isFinal) {
                                return successResponse;
                            }
                        }
                    }
                }
                else {
                    const nonTpActionLink = await this.getPosMotorNonTpOrTpActionLink(
                        query,
                        leadDetails,
                        baseUrl,
                        vehicleType,
                        leadId,
                        isBitlyUrl,
                        isRenewalPolicyThirdParty                        
                    );

                    successResponse.action_link = nonTpActionLink.actionLink;

                    if (nonTpActionLink.isFinal) {
                        return successResponse;
                    }
                }
            }
            const isPreviousPolicyClaimed = prevNcb === 0 ? "Yes" : "No";
            const leadUpdationData = {
                lead_id: query?.lmwLeadId,
                previous_claim: isPreviousPolicyClaimed,
            };
            this.updateClaimStatus(leadUpdationData);
            successResponse.action_link += "leadId=" + query.lmwLeadId;
            return successResponse;
        } catch (e) {
            const reqMedium = query?.reqMedium;
            const baseUrl = reqMedium === "POS" ? Constants?.POS_URL : Constants?.POS_APP_URL;
            const successResponse = {
                message: "Success",
                action_link:
                    baseUrl + Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK + "leadId=" + query.lmwLeadId,
            };
            return successResponse;
        }
    }

    async getPosMotorNonTpOrTpActionLink(
        query: IGetActionLinkPosQuery,
        leadDetails: any,
        baseUrl: string,
        vehicleType: string,
        leadId: string,
        isBitlyUrl: any,
        isRenewalPolicyThirdParty: boolean = false,
        highestPointInsurerId: any = ""
    ): Promise<{ actionLink: string; isFinal: boolean }> {
        // For TP automation cases the caller has already overridden previous_insurer_id with the highest-point insurer.
        const previousInsurerId = isRenewalPolicyThirdParty && highestPointInsurerId ? highestPointInsurerId : leadDetails?.lead?.previous_insurer_id;
        const checkInsurerIntegrated = await this.isInsurerIntegrated(previousInsurerId, vehicleType, leadId);
        const isCaseExpired = leadDetails?.lead?.pyp_end_date
            ? moment
                .tz(leadDetails?.lead?.pyp_end_date, "YYYY-MM-DD", true, "Asia/Kolkata")
                .isBefore(moment.tz("Asia/Kolkata"), "day")
            : false;
        
        const currentBucketOnPos = query?.currentBucket;

        const sendToQuotesPage = (!checkInsurerIntegrated && !isRenewalPolicyThirdParty) || currentBucketOnPos?.toLowerCase() === Constants.POS_CASE_LISTING_BUCKET.MISSED || isCaseExpired;

        // if (!checkInsurerIntegrated) {
        //     if (Number(isBitlyUrl) && !isCaseExpired) {
        //         return { actionLink: leadDetails?.lead?.bitly_url, isFinal: true };
        //     }
        //     return { actionLink: baseUrl + Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK, isFinal: false };
        // }


        // if (currentBucketOnPos?.toLowerCase() === Constants.POS_CASE_LISTING_BUCKET.MISSED || isCaseExpired) {
        //     return { actionLink: baseUrl + Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK, isFinal: false };
        // }

        if (sendToQuotesPage){
            return { actionLink: baseUrl + Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK, isFinal: false };
        }

        return {
            actionLink: baseUrl + (await this.getPosFwTwActionLink(query, leadDetails, isRenewalPolicyThirdParty, checkInsurerIntegrated, highestPointInsurerId)),
            isFinal: false,
        };
    }

    /**
     * Reads a config document from the `config` collection by its config_name and
     * returns its config_value (or null when the config is missing).
     */
    async getConfigValueByName(configName: string): Promise<any> {
        const [configData] = await this.configRepository.find({ config_name: configName });
        return configData?.config_value ?? null;
    }

    /**
     * TP automation is enabled only for the dealers whitelisted in the
     * TP_AUTOMATION_DEALER_IDS config document.
     */
    async isTpAutomationDealer(dealerId: string | number): Promise<boolean> {
        try {
            if (dealerId === undefined || dealerId === null || dealerId === "") {
                return false;
            }

            const configValue = await this.getConfigValueByName(Constants.DB_CONFIG_KEYS.TP_AUTOMATION_DEALER_IDS);
            const dealerIds: Array<string | number> = configValue?.dealer_ids ?? [];

            return dealerIds.map((id) => `${id}`).includes(`${dealerId}`);
        } catch (e) {
            this.logger.error("SingleClickService ~ isTpAutomationDealer ~ err:", e);
            return false;
        }
    }

    /**
     * Fetches the whitelisted motor insurer ids from config and delegates the
     * IFM orchestrate rules-by-request API call to IfmServiceApi. Returns the
     * API response on success, or null so the caller can fall back to the
     * default TP behaviour.
     */
    async getTpAutomationRules(query: IGetActionLinkPosQuery, leadDetails: any, leadId: string): Promise<any> {
        const insurerConfigValue = await this.getConfigValueByName(Constants.DB_CONFIG_KEYS.MOTOR_INSURER_IDS);
        const insurerIds: string[] = insurerConfigValue?.insurer_ids ?? [];

        return this.ifmServiceApi.getTpAutomationRules(
            Constants.MODULE_NAMES.SINGLE_CLICK,
            query,
            leadDetails,
            leadId,
            insurerIds,
        );
    }

    async getB2CMotorActionLink(query: IGetActionLinkB2CQuery) {
        const vehicleType = Constants?.VEHICLE_TYPE[query?.vehicleType?.toUpperCase()];
        const leadId = query?.lmwLeadId;
        try {
            const reqMedium = Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2cLeadCount;
            const leadDetails = await this.getLeadDetails(leadId, reqMedium);
            const previousInsurerId = leadDetails?.lead?.previous_insurer_id;
            const checkInsurerIntegrated = await this.isInsurerIntegrated(previousInsurerId, vehicleType, leadId);
            const offlineInsurerLink: string = leadDetails?.lead?.bitly_url;
            let actionLink =
                vehicleType === Constants.vehicleCategoryMapping.bike ? Constants.B2C_BIKE_URL : Constants.B2C_CAR_URL;

            if (checkInsurerIntegrated) {
                const getPreviousQuoteParams: IGetActionLinkPosQuery = {
                    lmwLeadId: leadId,
                    vehicleType: vehicleType,
                    reqMedium: reqMedium,
                    prevNcb: query?.prevNcb,
                    bitlyUrl: offlineInsurerLink,
                };

                const previousQuote = await this.getPreviousQuote(leadDetails, getPreviousQuoteParams);

                if (!previousQuote.length) {
                    //quotes page link
                    actionLink +=
                        Constants.B2C_SINGLE_CLICK_URL.QUOTES_PAGE +
                        leadId +
                        Constants.B2C_SINGLE_CLICK_URL.DISABLE_SINGLE_CLICK;
                } else {
                    const planId = previousQuote && previousQuote[0]?.planId;
                    const selectedQuotesResponse = await this.pushSelectedQuotes(
                        planId,
                        leadId,
                        previousInsurerId,
                        vehicleType,
                    );

                    actionLink += this.getB2CActionLinkForPrevquoteFound(selectedQuotesResponse, leadId);
                }
            } else {
                //quotes page link
                actionLink +=
                    Constants.B2C_SINGLE_CLICK_URL.QUOTES_PAGE +
                    leadId +
                    Constants.B2C_SINGLE_CLICK_URL.DISABLE_SINGLE_CLICK;
            }

            return { message: "Success", action_link: actionLink };
        } catch (e) {
            let actionLink =
                vehicleType === Constants.vehicleCategoryMapping.bike ? Constants.B2C_BIKE_URL : Constants.B2C_CAR_URL;
            actionLink +=
                Constants.B2C_SINGLE_CLICK_URL.QUOTES_PAGE +
                leadId +
                Constants.B2C_SINGLE_CLICK_URL.DISABLE_SINGLE_CLICK;
            return { message: "Success", action_link: actionLink };
        }
    }

    private getB2CActionLinkForPrevquoteFound(selectedQuotesResponse: any, leadId: string) {
        let actionLink = "";
        const isSelectedQuotesResponseSuccess =
            selectedQuotesResponse?.body?.message.toLowerCase() ===
                MessageConstants?.SELECTED_QUOTES_SUCCESS_RESPONSE ||
            selectedQuotesResponse?.data?.message.toLowerCase() === MessageConstants?.SELECTED_QUOTES_SUCCESS_RESPONSE;

        if (isSelectedQuotesResponseSuccess && !selectedQuotesResponse?.body?.quoteErrors?.length) {
            //proposalLink
            actionLink = Constants.B2C_SINGLE_CLICK_URL.PROPOSAL_PAGE + `${leadId}#step1`;
        } else {
            //quotes page link
            actionLink =
                Constants.B2C_SINGLE_CLICK_URL.QUOTES_PAGE +
                leadId +
                Constants.B2C_SINGLE_CLICK_URL.DISABLE_SINGLE_CLICK;
        }

        return actionLink;
    }

    async getPosFwTwActionLink(query: IGetActionLinkPosQuery, leadDetails: any, isTpAutomation = false, checkInsurerIntegrated = true, highestPointInsurerId = "") {
        const isBitlyUrl = query?.bitlyUrl;
        try {
            const vehicleType = query?.vehicleType;
            const leadId = query?.lmwLeadId;
            const reqMedium = query?.reqMedium;
            const previousInsurerId = isTpAutomation ? highestPointInsurerId : leadDetails?.lead?.previous_insurer_id;

            // For TP automation cases the proposal link carries an extra param so the UI can show the TP automation tag.
            const proposalFormActionLink =
                (reqMedium === "POS"
                    ? Constants.POS_PROPOSAL_FORM_ACTION_LINK
                    : Constants.POS_APP_PROPOSAL_FORM_ACTION_LINK) +
                (isTpAutomation ? Constants.POS_TP_AUTOMATION_PROPOSAL_PARAM : "");

            const previousQuote = await this.getPreviousQuote(leadDetails, query, isTpAutomation, checkInsurerIntegrated, highestPointInsurerId);

            if (!previousQuote.length) {
                // if (Number(isBitlyUrl)) {
                //     return Constants.POS_MOTOR_NON_INTEGRATED_ACTION_LINK;
                // }
                return Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK;
            }

            const planId = previousQuote && previousQuote[0]?.planId;
            const selectedQuotesResponse = await this.pushSelectedQuotes(
                planId,
                leadId,
                previousInsurerId,
                vehicleType,
            );

            if (
                selectedQuotesResponse?.body?.message.toLowerCase() ===
                    MessageConstants?.SELECTED_QUOTES_SUCCESS_RESPONSE &&
                !selectedQuotesResponse?.body?.quoteErrors?.length
            ) {
                return proposalFormActionLink;
            }

            if (
                selectedQuotesResponse?.data?.message.toLowerCase() ===
                    MessageConstants?.SELECTED_QUOTES_SUCCESS_RESPONSE &&
                !selectedQuotesResponse?.body?.quoteErrors?.length
            ) {
                return proposalFormActionLink;
            }

            // if (Number(isBitlyUrl)) {
            //     return Constants.POS_MOTOR_NON_INTEGRATED_ACTION_LINK;
            // }

            return Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK;
        } catch (e) {
            // if (Number(isBitlyUrl)) {
            //     return Constants.POS_MOTOR_NON_INTEGRATED_ACTION_LINK;
            // }
            return Constants.POS_MOTOR_QUOTES_LISTING_PAGE_ACTION_LINK;
        }
    }

    async isInsurerIntegrated(previousInsurerId: string, vehicleType: string, leadId: string) {
        try {
            vehicleType = Constants.VEHICLE_TYPE_MAPPINGS[`${vehicleType}`];
            const filters = `?vehicleType=${vehicleType}&insurerId=${previousInsurerId}`;
            let url = Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.BASE_URL;
            url += Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.ENABLED_INSURERS.URL + filters;

            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.ENABLED_INSURERS.API_NAME,
                leadId,
                url,
            };

            const enabledInsurerResponse = await this.thirdPartyUtility.get2(params);
            const enabledInsurers = enabledInsurerResponse?.data[vehicleType];

            return enabledInsurers && enabledInsurers[`${previousInsurerId}`] ? true : false;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async getPreviousQuote(leadDetails: any, query: IGetActionLinkPosQuery, isTpAutomation = false, checkInsurerIntegrated = true, highestPointInsurerId="") {
        try {
            const vehicleType = query?.vehicleType;
            const leadId = query?.lmwLeadId;
            const reqMedium = query?.reqMedium;
            const filters = `?request_source=${reqMedium}`;
            const prevNcb: number = query?.prevNcb;
            let url =
                Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.BASE_URL +
                Constants.PRODUCT_TYPE_MAPPING.motor +
                "/" +
                Constants.VEHICLE_TYPE_MAPPINGS[`${vehicleType}`];
            url += Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.SERVICE.ASYNC_QUOTES.URL + filters;
            const body = this.prepareAsyncQuotesApiBody(leadDetails, leadId, prevNcb, isTpAutomation, checkInsurerIntegrated, highestPointInsurerId);

            const params: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.SERVICE.ASYNC_QUOTES.API_NAME,
                leadId,
                url,
                body,
            };

            const asyncQuotesResponse = await this.thirdPartyUtility.post2(params);
            return asyncQuotesResponse.data.quotes;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SC004", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async getLeadDetails(leadId: string, reqMedium: string) {
        try {
            const filters = `?request_source=${reqMedium}&leadId=${leadId}`;
            let url = Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL;
            url += Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.LEAD_DETAILS.URL + filters;

            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.LEAD_DETAILS.API_NAME,
                leadId,
                url,
            };

            const leadDetailsResponse = await this.thirdPartyUtility.get2(params);

            return leadDetailsResponse.data;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SC005", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    prepareAsyncQuotesApiBody(leadDetails: any, leadId: string, prevNcb: number, isTpAutomation = false, checkInsurerIntegrated = true, highestPointInsurerId = "") {
        try {
            let isRenewal = 1;
            let currentInsurer = leadDetails?.lead?.previous_insurer_id;
            const isHighestPointInsurerAndPrevInsurerSame = highestPointInsurerId == leadDetails?.lead?.previous_insurer_id;

            if (isTpAutomation && checkInsurerIntegrated && isHighestPointInsurerAndPrevInsurerSame){
                isRenewal = 1;
                currentInsurer = highestPointInsurerId;
            }else if(isTpAutomation){
                isRenewal = 0;
                currentInsurer = highestPointInsurerId;
            }

            const currentInsurerId = isTpAutomation && highestPointInsurerId ? highestPointInsurerId : leadDetails?.lead?.previous_insurer_id; 
            const asyncQuotesBody = {
                leadId: leadId,
                apiKey: Constants?.THIRD_PARTY_SERVICE_URL?.BROKERAGE_QUOTES_SERVICE?.API_KEY,
                source: leadDetails?.lead?.source,
                subSource: leadDetails?.lead?.sub_source,
                policyType: leadDetails?.lead?.policy_type,
                businessType: leadDetails?.lead?.lead_type,
                customerType: leadDetails?.lead?.customer_type,
                isRenewal: isRenewal,
                policyNo: leadDetails?.lead?.prev_policy_no,
                registrationNo: leadDetails?.proposal?.registration_number,
                idv: leadDetails?.lead?.prev_idv,
                rtoCode: leadDetails?.lead?.rto_code,
                variantId: leadDetails?.lead?.central_version_id,
                registrationDate: leadDetails?.lead?.registration_date
                    ? moment(leadDetails?.lead?.registration_date).format("YYYY-MM-DD")
                    : "",
                manufactureDate: leadDetails?.lead?.manufacturing_date
                    ? moment(leadDetails?.lead?.manufacturing_date).format("YYYY-MM-DD")
                    : "",
                versionId: leadDetails?.lead?.central_version_id,
                dealerId: leadDetails?.lead?.dealer_id,
                isLpgCngKit: leadDetails?.lead?.filters?.isLpgCngKit,
                kitType: leadDetails?.lead?.filters?.kitType,
                lpgCngKitValue: leadDetails?.lead?.filters?.lpgCngKitValue,
                prevInsurerId: leadDetails?.lead?.previous_insurer_id,
                prevPolicyEndDate: leadDetails?.lead?.pyp_end_date_ymd
                    ? moment(leadDetails?.lead?.pyp_end_date_ymd).format("YYYY-MM-DD")
                    : "",
                isPrevPolicyClaimed: prevNcb === 0 ? 1 : 0,
                prevNcbPercentage: prevNcb === 0 ? 0 : Number(leadDetails?.lead?.prev_ncb_percent),
                isPrevPolicyExpiredBeforeNinetyDays: leadDetails?.lead?.filters?.isPrevPolicyExpiredBeforeNinetyDays,
                passengerCover: Number(leadDetails?.lead?.filters?.passengerCover) ?? 0,
                electricalAccessories: leadDetails?.lead?.selected_quote?.electricalAccessoriesPremium,
                nonElectricalAccessories: leadDetails?.lead?.selected_quote?.nonElectricalAccessoriesPremium,
                voluntaryDeductible: leadDetails?.lead?.filters?.voluntaryDeductible,
                sessionId: leadDetails?.lead?.sessionId ?? "",
                prevPolicyType: leadDetails?.lead?.previous_policy_type,
                policyTenure: leadDetails?.lead?.selected_quote?.policyTenure,
                isTppdDiscount: leadDetails?.lead?.isTppdDiscount ?? null,
                insurers: currentInsurer,
            };

            return asyncQuotesBody;
        } catch (e) {
            throw new Error(e);
        }
    }

    async pushSelectedQuotes(planId: number, leadId: string, insurerId: string | number, vehicleType: string) {
        try {
            let url =
                Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.BASE_URL +
                Constants.PRODUCT_TYPE_MAPPING.motor +
                "/" +
                Constants.VEHICLE_TYPE_MAPPINGS[`${vehicleType}`];
            url += Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.SERVICE.SELECTED_QUOTES.URL;
            const body = {
                leadId: leadId,
                insurerId,
                planId: `${planId}`,
            };

            const params: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_QUOTES_SERVICE.SERVICE.SELECTED_QUOTES.API_NAME,
                leadId,
                url,
                body,
            };

            const selectedQuotesResponse = await this.thirdPartyUtility.post2(params);

            return selectedQuotesResponse;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SC005", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    async updateClaimStatus(leadUpdationData: any) {
        try {
            const thirdPartyUtility: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.CREALE_UPDATE_LEAD.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.CREALE_UPDATE_LEAD.URL,
                body: leadUpdationData,
                leadId: leadUpdationData.lead_id,
            };
            await this.thirdPartyUtility.post2(thirdPartyUtility);
        } catch (error) {
            this.logger.error("Update Claim Status Error", error);
        }
    }
}
