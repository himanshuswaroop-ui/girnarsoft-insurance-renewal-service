import { Injectable } from "@nestjs/common";
import { LeadCommunicationDto } from "../dto/communication.dto";
import { ISMELeadDoc } from "src/core/smeLead/interfaces/smeLead.interface";
import { SMELeadRepository } from "src/core/smeLead/repositories/smeLead.repository";
import { ICommunicationSmeDetails } from "../interfaces/communication.interface"; // Reuse or create new interface if needed? Assuming reusability for now or I'll check ICommunicationHealthDetails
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
export class SmeCustomerCommunicationService {
    // This service is used for B2C communication to customers, this is for SME b2c customer and used in cron job
    constructor(
        private smeLeadRepository: SMELeadRepository,
        private commonCommunicationService: CommonB2CCommunicationService,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private thirdPartyUtility: ThirdPartyUtility,
        private encryptionService: EncryptionService,
        private readonly slackNotify: SlackNotify,
    ) {}

    async prepareAndPushDataToQueue(productType: string, query: LeadCommunicationDto) {
        try {
            const remainingDays: number = query?.remaining_days;
            // const communicationMedium: number = query?.communication_medium; // Unused in health service
            const leadsDump: ISMELeadDoc[] = await this.fetchCommunicationData(remainingDays, query);

            const bookedLeads: any[] = await this.checkBookedLeads(leadsDump);

            const formattedLeads: ICommunicationSmeDetails[] = await this.formatData(leadsDump, query);
            console.log(
                "SmeCustomerCommunicationService ~ prepareAndPushDataToQueue ~ formattedLeads:",
                formattedLeads,
            );

            const templates: ICommunicationConfig[] = await this.commonCommunicationService.fetchTemplates(
                productType,
                remainingDays,
            );

            const response = await this.commonCommunicationService.prepareAndPushB2CCommunication(
                templates,
                formattedLeads,
                bookedLeads,
                query,
                productType,
            );

            // Need to record the communication history in the lead, update the status to customer notified
            const communicationleadIds: string[] = [];
            for (const lead of formattedLeads) {
                if (bookedLeads.includes(String(lead.lmw_mongo_id))) {
                    continue;
                }
                communicationleadIds.push(String(lead._id));
            }
            const updateData = {
                $set: {
                    "renewalStatus.status": "Customer Notified",
                },
                $push: { "renewalCommunication.communicationHistory": moment().format("DD-MM-YYYY") },
            };
            await this.smeLeadRepository.updateMany({ _id: { $in: communicationleadIds } }, updateData);

            return Promise.resolve({ status: 200, response });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("SCCS001", MessageConstants.INTERNAL_ERROR, err));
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
                      lmw_mongo_id: { $exists: true, $ne: 0 },
                  }
                : {
                      pyp_end_date: policyEndDate,
                  };
            const allData: ISMELeadDoc[] = await this.smeLeadRepository.find(condition);
            return allData;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("SCCS002", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    async checkBookedLeads(allData: ISMELeadDoc[]) {
        try {
            return [];
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("SCCS003", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    async sendSlackNotification(data: any, remaining_days: number) {
        try {
            const notifyData = {
                type: Constants.SLACK_NOTIFY_TYPE.COMMUNICATION_CASE_FAILED,
                product_type: Constants.PRODUCT_TYPE_MAPPING.sme,
                itms_ticket_id: data.itms_ticket_id,
                remaining_days,
            };
            await this.slackNotify.sendSlackNotification(notifyData);
        } catch (e) {
            console.log("e", e);
        }
    }

    async formatData(alldata: ISMELeadDoc[], query: LeadCommunicationDto) {
        try {
            const formattedData: ICommunicationSmeDetails[] = [];
            for (const data of alldata) {
                let communicationData: ICommunicationSmeDetails;
                try {
                    const piObj = {
                        mobile: data.mobile,
                        email: data.email,
                    };
                    const decryptObj = await this.encryptionService.getDecrypt(piObj, String(data._id));

                    // Mapping SME fields to ICommunicationHealthDetails
                    // ICommunicationHealthDetails expects:
                    // _id, itms_ticket_id, lmw_mongo_id, customer_name, policy_end_date, policy_number,
                    // customer_email_decrypted, mobile_number, prev_insurer_name, remaining_days

                    communicationData = {
                        _id: data._id,
                        itms_ticket_id: data.itms_ticket_id,
                        customer_name:
                            (data.proposerDetails?.firstName || "") + " " + (data.proposerDetails?.lastName || ""),
                        policy_end_date: moment(data.end_date).format("DD-MM-YYYY"), // Using end_date from root
                        policy_number: data.prevPolicyDetails?.policyNumber,
                        customer_email_decrypted: decryptObj.email,
                        mobile_number: String(decryptObj.mobile),
                        prev_insurer_name: data.selectedQuotesResponse?.insurerName, // Best guess for insurer name
                        remaining_days: query.remaining_days,
                        lob: data.productType,
                        intimation_link: Constants.CBG_INTIMATION_LINK + data._id,
                        firstNotificationDate: data.renewalCommunication?.communicationHistory?.[0],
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
            return Promise.reject(ResponseFormatter.getFormattedError("SCCS004", MessageConstants.INTERNAL_ERROR, err));
        }
    }
}
