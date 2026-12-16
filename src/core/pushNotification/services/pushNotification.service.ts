import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import CaseListingService from "src/core/common/services/caseListingService.service";
import FraudMitigationService from "src/core/common/services/fraudMitigation.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { Logger } from "winston";
import { NudgesConsumedData, NudgesInitQueryParam } from "../dto/pushNotification.dto";
import { PushNotificationRepository } from "../repositories/pushNotification.repository";
import moment = require("moment-timezone");
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import {
    IRenewalPendingCustNameEvent,
    IRenewalPendingRegNoEvent,
    IUnionEventData,
    IWeeklyOrDailyCountEvent,
} from "../interfaces/pushNotification.interface";
import { PushNotificationDealerRepository } from "../repositories/pushNotificationDealers.repository";

@Injectable()
export class PushNotificationService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private configRepository: ConfigRepository,
        private caseListingService: CaseListingService,
        private fraudMitigationService: FraudMitigationService,
        private readonly pushNotificationRepository: PushNotificationRepository,
        private readonly pushNotificationDealerRepository: PushNotificationDealerRepository,
        private rabbitMqClient: RabbitMqClient,
    ) {}

    public async initiateNudgesProcess(query: NudgesInitQueryParam) {
        try {
            const condition = {
                date: { $ne: moment().format("YYYY-MM-DD") },
            };
            const limit = query.limit ? query.limit : 100;
            const dealerList = await this.pushNotificationDealerRepository.find(condition, 0, limit);
            const channelIamIds = [];
            for (const dealer of dealerList) {
                const data = {
                    channelIamId: dealer.channel_iam_id,
                };
                channelIamIds.push(dealer._id);

                this.rabbitMqClient.producer(
                    Constants.QUEUE_CONFIG.renewalPartnerNudgesExchange,
                    Constants.QUEUE_CONFIG.renewalPartnerNudgesRoutingKey,
                    data,
                );
            }
            await this.pushNotificationDealerRepository.updateMany(
                { _id: { $in: channelIamIds } },
                { $set: { date: moment().format("YYYY-MM-DD") } },
            );
            return Promise.resolve({ status: true, message: "Data preperation initiated" });
        } catch (err) {
            console.log(err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PNS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public async processConsumerData(msg: NudgesConsumedData) {
        try {
            const { dailyCountReqData, weeklyCountReqData } = this.prepareCaseListingCountReqData(msg);
            const dailyHealthCountRes = await this.caseListingService.getRenewalsCount({
                ...dailyCountReqData,
                productType: Constants.PRODUCT_TYPE_MAPPING.health,
            });
            const dailyMotorCountRes = await this.caseListingService.getRenewalsCount({
                ...dailyCountReqData,
                productType: Constants.PRODUCT_TYPE_MAPPING.motor,
            });
            const weeklyHealthCountRes = await this.caseListingService.getRenewalsCount({
                ...weeklyCountReqData,
                productType: Constants.PRODUCT_TYPE_MAPPING.health,
            });
            const weeklyMotorCountRes = await this.caseListingService.getRenewalsCount({
                ...weeklyCountReqData,
                productType: Constants.PRODUCT_TYPE_MAPPING.motor,
            });

            const dailyCountTotal = dailyHealthCountRes.upcoming + dailyMotorCountRes.upcoming;
            const weeklyCountTotal = weeklyHealthCountRes.upcoming + weeklyMotorCountRes.upcoming;

            const dailyMotorList = await this.caseListingService.getRenewalListing({
                ...dailyCountReqData,
                productType: Constants.PRODUCT_TYPE_MAPPING.motor,
                limit: 3,
            });
            let dailyHealthList = [];
            if (dailyHealthCountRes.upcoming > dailyMotorCountRes.upcoming) {
                dailyHealthList = await this.caseListingService.getRenewalListing({
                    ...dailyCountReqData,
                    productType: Constants.PRODUCT_TYPE_MAPPING.health,
                    limit: 3,
                });
            }

            const customerNames = [];
            if (dailyHealthList.length) {
                for (const healthLead of dailyHealthList) {
                    customerNames.push(healthLead.customerName);
                }
            }

            const motorRegNumbers = [];
            if (dailyMotorList) {
                for (const motorLead of dailyMotorList) {
                    motorRegNumbers.push(motorLead.registrationNumber);
                    if (customerNames.length < 3) {
                        customerNames.push(motorLead.customerName);
                    }
                }
            }

            const eventAggregateData: any = {
                nameOfEventTriggered: [],
            };
            // No of policies expiring today - Daily
            const dailyEventData: IWeeklyOrDailyCountEvent = {
                motor_nop: dailyMotorCountRes.upcoming,
                health_nop: dailyHealthCountRes.upcoming,
                total_nop: dailyCountTotal,
                date: moment().format("YYYY-MM-DD"),
            };
            eventAggregateData.dailyEventData = dailyEventData;
            if (dailyCountTotal) {
                eventAggregateData.nameOfEventTriggered.push(Constants.PUSH_NOTIFICATION_CONSTANTS.dailyCountEventName);
                this.fireEventToFraudMitigationService(
                    msg.channelIamId,
                    Constants.PUSH_NOTIFICATION_CONSTANTS.dailyCountEventName,
                    dailyEventData,
                );
            }
            // No of renewal policies pending in this week - Mon, Thu, Sat
            const weeklyEventData: IWeeklyOrDailyCountEvent = {
                motor_nop: weeklyMotorCountRes.upcoming,
                health_nop: weeklyHealthCountRes.upcoming,
                total_nop: weeklyCountTotal,
                date: moment().format("YYYY-MM-DD"),
            };
            eventAggregateData.weeklyEventData = weeklyEventData;
            if (weeklyCountTotal) {
                eventAggregateData.nameOfEventTriggered.push(
                    Constants.PUSH_NOTIFICATION_CONSTANTS.weeklyCountEventName,
                );
                this.fireEventToFraudMitigationService(
                    msg.channelIamId,
                    Constants.PUSH_NOTIFICATION_CONSTANTS.weeklyCountEventName,
                    weeklyEventData,
                );
            }
            // Focus on multiple renewal leads - 3 customer name - Daily
            const customerNameEventData: IRenewalPendingCustNameEvent = {
                customerNames,
                date: moment().format("YYYY-MM-DD"),
            };
            eventAggregateData.customerNameEventData = customerNameEventData;
            if (customerNames && customerNames.length) {
                eventAggregateData.nameOfEventTriggered.push(
                    Constants.PUSH_NOTIFICATION_CONSTANTS.multipleLeadsWithName,
                );
                this.fireEventToFraudMitigationService(
                    msg.channelIamId,
                    Constants.PUSH_NOTIFICATION_CONSTANTS.multipleLeadsWithName,
                    customerNameEventData,
                );
            }
            // Focus on multiple renewal leads - 3 reg number - Daily
            const motorRegEventData: IRenewalPendingRegNoEvent = {
                motorRegNumbers,
                date: moment().format("YYYY-MM-DD"),
            };
            eventAggregateData.motorRegEventData = motorRegEventData;
            if (motorRegNumbers && motorRegNumbers.length) {
                eventAggregateData.nameOfEventTriggered.push(
                    Constants.PUSH_NOTIFICATION_CONSTANTS.multipleLeadsWithRegNumber,
                );
                this.fireEventToFraudMitigationService(
                    msg.channelIamId,
                    Constants.PUSH_NOTIFICATION_CONSTANTS.multipleLeadsWithRegNumber,
                    motorRegEventData,
                );
            }

            await this.storeEventDataInDb(msg, eventAggregateData);
            return Promise.resolve({
                success: true,
            });
        } catch (err) {
            this.logger.error("PushNotificationService ~ processConsumerData ~ err:", err);
            return Promise.resolve({
                success: false,
            });
        }
    }

    private async getConfigVal(config_name: string) {
        try {
            const [configData] = await this.configRepository.find({ config_name });
            if (configData?.config_value) {
                return configData.config_value;
            }
            return Promise.reject(ResponseFormatter.getFormattedError("PNS003", MessageConstants.NO_CONFIG_FOUND));
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PNS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareCaseListingCountReqData(param: NudgesConsumedData) {
        try {
            const weekStartDate = moment().isoWeekday(1).format("YYYY-MM-DD");
            const weekEndDate = moment().isoWeekday(7).format("YYYY-MM-DD");
            const dailyStartDate = moment().format("YYYY-MM-DD");
            const dailyEndDate = moment().format("YYYY-MM-DD");
            const dailyCountReqData = {
                policyExpiryDateRange: {
                    startDate: dailyStartDate,
                    endDate: dailyEndDate,
                },
                leadsExpiryDateRange: {
                    startDate: weekStartDate,
                    endDate: weekEndDate,
                },
                channelIamId: param.channelIamId,
                dealerId: param.dealerId,
            };
            const weeklyCountReqData = {
                policyExpiryDateRange: {
                    startDate: weekStartDate,
                    endDate: weekEndDate,
                },
                leadsExpiryDateRange: {
                    startDate: weekStartDate,
                    endDate: weekEndDate,
                },
                channelIamId: param.channelIamId,
                dealerId: param.dealerId,
            };
            return { dailyCountReqData, weeklyCountReqData };
        } catch (err) {
            throw ResponseFormatter.getFormattedError("PNS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }

    private async fireEventToFraudMitigationService(
        channelIamId: string,
        eventName: string,
        eventData: IUnionEventData,
    ) {
        try {
            const eventDataPrep = {
                type: "event",
                data: {
                    ...eventData,
                    userId: channelIamId,
                    eventName,
                },
            };
            const eventPushResponse = await this.fraudMitigationService.fireEventForWebengage(
                channelIamId,
                eventDataPrep,
            );
            return Promise.resolve(eventPushResponse);
        } catch (err) {
            this.logger.error("PushNotificationService ~ fireEventToFraudMitigationService ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PNS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async storeEventDataInDb(msg: NudgesConsumedData, eventAggregateData: any) {
        try {
            const filters = {
                channel_iam_id: msg.channelIamId,
                date: moment().format("YYYY-MM-DD"),
            };
            const updateData = {
                renewal_daily_event_data: eventAggregateData.dailyEventData,
                renewal_weekly_event_data: eventAggregateData.weeklyEventData,
                renewal_pending_customer_event: eventAggregateData.customerNameEventData,
                renewal_pending_motor_regno_event: eventAggregateData.motorRegEventData,
                event_triggered_names: eventAggregateData.nameOfEventTriggered,
            };
            this.pushNotificationRepository.insertOrUpdateDocument(filters, updateData);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("PNS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
