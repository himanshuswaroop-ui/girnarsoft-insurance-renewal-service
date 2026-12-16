import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { ISlackNotifyRequest } from "../interfaces/ISlackNotify";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";

@Injectable()
export default class SlackNotify {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    async sendSlackNotification(notifyData: any) {
        try {
            let requestData: any;
            switch (notifyData.type) {
                case Constants.SLACK_NOTIFY_TYPE.HEALTH_LEAD_PUSH:
                    requestData = await this.prepareDataForHealthLead(notifyData);
                    break;
                case Constants.SLACK_NOTIFY_TYPE.DEAD_LETTER_QUEUE:
                    requestData = await this.prepareDataForDLQ(notifyData);
                    break;
                case Constants.SLACK_NOTIFY_TYPE.COMMUNICATION_CASE_FAILED:
                    requestData = await this.prepareDataForCommunication(notifyData);
                    break;
                case Constants.SLACK_NOTIFY_TYPE.WHATSAPP_B2B_COMMUNICATION_FAILED:
                    requestData = await this.prepareDataForWhatsappB2BCommunication(notifyData);
                    break;
                case Constants.SLACK_NOTIFY_TYPE.COMMUNICATION_CASE_DLQ:
                    requestData = await this.prepareDataForCommunicationDLQ(notifyData);
                    break;
                default:
                    requestData = { text: notifyData.text };
                    break;
            }
            const response = await this.thirdPartyUtility.post2({
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: `${Constants.THIRD_PARTY_SERVICE_URL.SLACK.API_NAME}`,
                url: `${Constants.THIRD_PARTY_SERVICE_URL.SLACK.BASE_URL}`,
                body: requestData,
                correlationId: "",
                leadId: "",
            });
            return Promise.resolve(true);
        } catch (err) {
            console.log("err", err);
            return Promise.resolve(true);
        }
    }

    prepareDataForCommunicationDLQ(notifyData: any) {
        if (notifyData?.data?.data?.to?.includes("support@insurancedekho.com")) {
            throw new Error("Do Not send slack notification for support email");
        }
        return {
            text: "Communication is not sent for data " + " ``` " + JSON.stringify(notifyData) + " ``` ",
        };
    }

    prepareDataForHealthLead(notifyData: ISlackNotifyRequest) {
        try {
            const requestData = {
                blocks: [
                    {
                        type: "header",
                        text: {
                            type: "plain_text",
                            text: "Health Renewal Failed Cases",
                            emoji: true,
                        },
                    },
                    {
                        type: "section",
                        fields: [
                            {
                                type: "mrkdwn",
                                text: `*Date:*\n ${notifyData.date}`,
                            },
                            {
                                type: "mrkdwn",
                                text: `*Total Count:*\n ${notifyData.totalCount}`,
                            },
                        ],
                    },
                    {
                        type: "section",
                        fields: [
                            {
                                type: "mrkdwn",
                                text: `*Success Count:*\n ${notifyData.successCount}`,
                            },
                            {
                                type: "mrkdwn",
                                text: `*Failed Count:*\n ${notifyData.failedCount}`,
                            },
                        ],
                    },
                ],
            };
            return requestData;
        } catch (err) {
            return { text: JSON.stringify(err) };
        }
    }

    prepareDataForDLQ(data: any) {
        try {
            const notifyObj = {
                queue_name: data.queue_name,
                itms_id: data.data?.itms_ticket_id ?? "",
            };
            return {
                text:
                    "Message failed after several retries. For details check db. Basic Info " +
                    " ``` " +
                    JSON.stringify(notifyObj) +
                    " ``` ",
            };
        } catch (err) {
            return {
                text: "One lead push failed after several retries. For further info check logs",
            };
        }
    }

    prepareDataForCommunication(data: any) {
        try {
            return {
                text:
                    "Communication is not sent for product " +
                    data.product_type +
                    " itms_id " +
                    data.itms_ticket_id +
                    " to be sent at T-" +
                    data.remaining_days,
            };
        } catch (err) {
            return {
                text: "One Communication is not sent. For further info check logs",
            };
        }
    }

    prepareDataForWhatsappB2BCommunication(data: any) {
        try {
            return {
                text:
                    "Whatsapp B2B Communication is not sent for product " +
                    data.product_type +
                    " itms_id " +
                    data.itms_ticket_id +
                    " Reason: " +
                    data.reason,
            };
        } catch (err) {
            return {
                text: "One Communication is not sent. For further info check logs",
            };
        }
    }
}
