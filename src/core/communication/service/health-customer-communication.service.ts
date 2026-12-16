import { Injectable } from "@nestjs/common";
import { LeadCommunicationDto } from "../dto/communication.dto";
import { IHealthLeadDoc } from "src/core/healthLead/interfaces/healthLead.interface";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { ICommunicationHealthDetails } from "../interfaces/communication.interface";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { CommonB2CCommunicationService } from "./common-b2c-communication.service";
import moment from "moment";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ILooseObject } from "src/helper/Utils";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { EncryptionService } from "src/core/common/services/encryption.service";
import SlackNotify from "src/core/common/services/slackNotify.service";

@Injectable()
export class HealthCustomerCommunicationService {
    // This service is used for B2C communication to customers, this is for health b2c customer and used in cron job
    constructor(
        private healthLeadRepository: HealthLeadRepository,
        private commonCommunicationService: CommonB2CCommunicationService,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private thirdPartyUtility: ThirdPartyUtility,
        private encryptionService: EncryptionService,
        private readonly slackNotify: SlackNotify,
    ) {}

    async prepareAndPushDataToQueue(productType: string, query: LeadCommunicationDto) {
        try {
            const remainingDays: number = query?.remaining_days;
            const communicationMedium: number = query?.communication_medium;
            const leadsDump: IHealthLeadDoc[] = await this.fetchCommunicationData(remainingDays, query);
            // return(leadsDump);
            const bookedLeads: any[] = await this.checkBookedLeads(leadsDump);
            // const bookedLeads: any[] = [];
            console.log("HealthCustomerCommunicationService ~ prepareAndPushDataToQueue ~ bookedLeads:", bookedLeads);

            const formattedLeads: ICommunicationHealthDetails[] = await this.formatData(leadsDump, query);
            console.log(
                "HealthCustomerCommunicationService ~ prepareAndPushDataToQueue ~ formattedLeads:",
                formattedLeads,
            );

            const templates: ICommunicationConfig[] = await this.commonCommunicationService.fetchTemplates(
                productType,
                remainingDays,
            );
            console.log("HealthCustomerCommunicationService ~ prepareAndPushDataToQueue ~ templates:", templates);

            const response = await this.commonCommunicationService.prepareAndPushB2CCommunication(
                templates,
                formattedLeads,
                bookedLeads,
                query,
                productType,
            );

            return Promise.resolve({ status: 200, response });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("HCCS001", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    async fetchCommunicationData(remainingDays: number, query: LeadCommunicationDto) {
        try {
            const policyEndDate = query?.push_date
                ? moment(query.push_date).add(remainingDays, "days").format("YYYY-MM-DD")
                : moment().add(remainingDays, "days").format("YYYY-MM-DD");

            const condition = query?.itms_ticket_id
                ? {
                      itms_ticket_id: query.itms_ticket_id,
                      //   lms_lead_id: { $exists: true, $ne: 0 },
                      isB2CLead: true,
                  }
                : {
                      "previous_policy_details.policy_end_date": policyEndDate,
                      //   lms_lead_id: { $exists: true, $ne: 0 },
                      isB2CLead: true,
                  };

            const allData: IHealthLeadDoc[] = await this.healthLeadRepository.find(condition);
            return allData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("HCCS002", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    async checkBookedLeads(allData: IHealthLeadDoc[]) {
        try {
            const leadIds = allData.map((item) => item.lmw_mongo_id);
            if (!leadIds.length) return [];
            const reqBody = { leadIds: leadIds };
            const thirdPartyRequest: ThirdPartyPostDto = {
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.GET_BOOKED_LEADS.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_LMW.SERVICE.GET_BOOKED_LEADS.URL, /// "http://localhost:3024/health/renewal/ticket-status",
                body: reqBody,
                leadId: null,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };
            const apiResponse: ILooseObject = await this.thirdPartyUtility.post2(thirdPartyRequest);
            if (apiResponse.status !== 200) {
                return [];
            }
            return apiResponse.result;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("HCCS003", MessageConstants.INTERNAL_ERROR, err));
        }
    }
    async sendSlackNotification(data: any, remaining_days: number) {
        try {
            const notifyData = {
                type: Constants.SLACK_NOTIFY_TYPE.COMMUNICATION_CASE_FAILED,
                product_type: Constants.PRODUCT_TYPE_MAPPING.health,
                itms_ticket_id: data.itms_ticket_id,
                remaining_days,
            };
            await this.slackNotify.sendSlackNotification(notifyData);
        } catch (e) {
            console.log("e", e);
        }
    }

    async formatData(alldata: IHealthLeadDoc[], query: LeadCommunicationDto) {
        try {
            const formattedData: ICommunicationHealthDetails[] = [];
            for (const data of alldata) {
                let communicationData: ICommunicationHealthDetails;
                try {
                    const piObj = {
                        mobile: data.proposer_details?.mobile,
                        email: data.proposer_details?.email,
                    };
                    const decryptObj = await this.encryptionService.getDecrypt(piObj, String(data._id));
                    communicationData = {
                        _id: data._id,
                        itms_ticket_id: data.itms_ticket_id,
                        lmw_mongo_id: data.lmw_mongo_id,
                        customer_name: data.proposer_details?.full_name,
                        policy_end_date: data.previous_policy_details?.policy_end_date,
                        policy_number: data.previous_policy_details?.policy_number,
                        customer_email_decrypted: decryptObj.email,
                        mobile_number: String(decryptObj.mobile),
                        prev_insurer_name: data.order.order_details["1"]?.insurer_name,
                        remaining_days: query.remaining_days,
                    };
                    formattedData.push(communicationData);
                } catch (err) {
                    this.sendSlackNotification(data, query.remaining_days);
                    continue;
                }
            }

            return formattedData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("HCCS004", MessageConstants.INTERNAL_ERROR, err));
        }
    }
}
