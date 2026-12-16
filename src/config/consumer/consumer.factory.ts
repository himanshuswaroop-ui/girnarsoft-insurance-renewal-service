import { HealthLeadService } from "src/core/healthLead/services/healthLead.service";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { Constants } from "src/config/constants/constants";
import SlackNotify from "src/core/common/services/slackNotify.service";
import { MotorLeadService } from "src/core/motorLead/services/motorLead.service";
import { SMELeadService } from "src/core/smeLead/services/smeLead.service";
import { MotorOfflineSyncService } from "src/core/offlineSyncing/services/motor.service";
import { HealthOfflineSyncService } from "src/core/offlineSyncing/services/health.service";
import { QueueLogService } from "src/common/queueLog/queueLog.service";
import { PushNotificationService } from "src/core/pushNotification/services/pushNotification.service";
import { CommunicationConsumerService } from "src/core/communication/service/consumer-communication.service";
import { MotorB2BCustomerCommunicationConsumerService } from "src/core/communication/service/motor.b2b.customer.communication.consumer.service";
import { InsurerOfflineLinkAutoGeneration } from "src/core/bitly/services/insurer-offline-link-autogen.service";
import { ContactUpdateConsumerService } from "src/core/contactDetailsUpdate/services/contactDetailsUpdateConsumer.service";
import { RenewalNoticeMotorAPIService } from "src/core/renewalNotice/services/renewalNoticeMotorAPI.service";
import { LifePersistencyIntegrationConsumerService } from "src/core/lifePersistencyIntegration/services/lifePersistencyIntegrationConsumer.service";
import { LifeVoiceBotConsumerService } from "src/core/lifeVoiceBot/services/lifeVoiceBotConsumer.service";
import { HealthRenewalTaggingFailedConsumerService } from "src/core/healthLead/services/healthRenewalTaggingFailedConsumer.service";
import { LifeLeadConsumerService } from "src/core/lifeLead/services/lifeLeadConsumer.service";
import { MotorPypParsingService } from "src/core/motorLead/services/motorPypParsing.service";
import { PolicyDocumentSyncConsumerService } from "src/core/policyDocumentSync/services/policyDocumentSyncConsumer.service";
import { MotorAdvancedBotQuotesConsumerService } from "src/core/motorLead/services/motorAdvancedBotQuotesConsumer.service";

export const ConsumerFactory = {
    provide: RabbitMqClient,
    import: [],
    useFactory: async (
        queueLogService: QueueLogService,
        healthLeadService: HealthLeadService,
        slackNotify: SlackNotify,
        motorLeadService: MotorLeadService,
        smeLeadService: SMELeadService,
        motorOfflineSyncService: MotorOfflineSyncService,
        healthOfflineSyncService: HealthOfflineSyncService,
        pushNotificationService: PushNotificationService,
        communicationConsumerService: CommunicationConsumerService,
        motorB2BCustomerCommunicationConsumerService: MotorB2BCustomerCommunicationConsumerService,
        insurerOfflineLinkAutoGenService: InsurerOfflineLinkAutoGeneration,
        contactUpdateConsumerService: ContactUpdateConsumerService,
        renewalNoticeMotorConsumerService: RenewalNoticeMotorAPIService,
        lifePersistencyIntegrationConsumerService: LifePersistencyIntegrationConsumerService,
        lifeVoiceBotConsumerService: LifeVoiceBotConsumerService,
        healthRenewalTaggingFailedConsumerService: HealthRenewalTaggingFailedConsumerService,
        lifeLeadConsumerService: LifeLeadConsumerService,
        motorPypParsingService: MotorPypParsingService,
        policyDocumentSyncConsumerService: PolicyDocumentSyncConsumerService,
        motorAdvancedBotQuotesConsumerService: MotorAdvancedBotQuotesConsumerService,
    ): Promise<RabbitMqClient> => {
        const rabbitMqClient = await RabbitMqClient.initialize(queueLogService);
        // health lead flow consumers
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.healthRenewalLeadQueue, healthLeadService, {
            exchangeName: Constants.QUEUE_CONFIG.healthRenewalLeadExchange,
            routingKey: Constants.QUEUE_CONFIG.healthRenewalLeadRoutingKey,
        });
        await rabbitMqClient.dlqConsumer(Constants.QUEUE_CONFIG.healthRenewalLeadDLQ, healthLeadService, slackNotify);
        // motor lead flow consumers
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.motorRenewalLeadQueue, motorLeadService, {
            exchangeName: Constants.QUEUE_CONFIG.motorRenewalLeadExchange,
            routingKey: Constants.QUEUE_CONFIG.motorRenewalLeadRoutingKey,
        });
        await rabbitMqClient.dlqConsumer(Constants.QUEUE_CONFIG.motorRenewalLeadDLQ, motorLeadService, slackNotify);
        // motor PYP parsing flow consumers
        await rabbitMqClient.consumer(Constants.ADVANCED_MOTOR_BOT_CONFIG.QUEUE.NAME, motorPypParsingService, {
            exchangeName: Constants.ADVANCED_MOTOR_BOT_CONFIG.QUEUE.EXCHANGE,
            routingKey: Constants.ADVANCED_MOTOR_BOT_CONFIG.QUEUE.ROUTING_KEY,
        });
        await rabbitMqClient.dlqConsumer(Constants.ADVANCED_MOTOR_BOT_CONFIG.QUEUE.DLQ, motorPypParsingService, {
            sendSlackNotification: () => {
                console.log("skip");
            },
        });
        await rabbitMqClient.consumer(
            Constants.QUEUE_CONFIG.policyDocumentSyncQueue,
            policyDocumentSyncConsumerService,
            {
                exchangeName: Constants.QUEUE_CONFIG.policyDocumentSyncExchange,
                routingKey: Constants.QUEUE_CONFIG.policyDocumentSyncRoutingKey,
                skipDlq: true,
            },
        );
        // sme lead flow consumers
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.smeRenewalLeadQueue, smeLeadService, {
            exchangeName: Constants.QUEUE_CONFIG.smeRenewalLeadExchange,
            routingKey: Constants.QUEUE_CONFIG.smeRenewalLeadRoutingKey,
        });
        await rabbitMqClient.dlqConsumer(Constants.QUEUE_CONFIG.smeRenewalLeadDLQ, smeLeadService, slackNotify);
        // offline booking sync cosumers
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.renewalMotorOfflineBookingSync, motorOfflineSyncService, {
            autoAck: true,
        });
        await rabbitMqClient.consumer(
            Constants.QUEUE_CONFIG.renewalHealthOfflineBookingSync,
            healthOfflineSyncService,
            { autoAck: true },
        );
        // partner nudges
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.renewalPartnerNudgesQueue, pushNotificationService, {
            autoAck: true,
        });
        // b2c communication service
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.renewalCommunicationQueue, communicationConsumerService, {
            exchangeName: Constants.QUEUE_CONFIG.renewalCommunicationExchange,
            routingKey: Constants.QUEUE_CONFIG.renewalCommunicationRoutingKey,
        });
        await rabbitMqClient.dlqConsumer(
            Constants.QUEUE_CONFIG.renewalCommunicationDLQ,
            communicationConsumerService,
            slackNotify,
            Constants.SLACK_NOTIFY_TYPE.COMMUNICATION_CASE_DLQ,
        );
        await rabbitMqClient.consumer(
            Constants.QUEUE_CONFIG.renewalBitlyLinkAutoGen,
            insurerOfflineLinkAutoGenService,
            { autoAck: true },
        );
        // conact details update service
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.contactDetailsUpdateQueue, contactUpdateConsumerService, {
            exchangeName: Constants.QUEUE_CONFIG.contactDetailsUpdateExchange,
            routingKey: Constants.QUEUE_CONFIG.contactDetailsUpdateRoutingKey,
        });
        await rabbitMqClient.dlqConsumer(
            Constants.QUEUE_CONFIG.contactDetailsUpdateDLQ,
            contactUpdateConsumerService,
            {
                sendSlackNotification: () => {
                    console.log("skip");
                },
            }, // no slack notification will be send in this case
        );
        await rabbitMqClient.consumer(
            Constants.QUEUE_CONFIG.renewalNoticeMotorQueue,
            renewalNoticeMotorConsumerService,
            { autoAck: true },
        );
        // life persistency integration
        await rabbitMqClient.consumer(
            Constants.QUEUE_CONFIG.renewalLifeTicketsSync,
            lifePersistencyIntegrationConsumerService,
            { autoAck: true },
        );
        // life voice bot
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.renewalLifeVoiceBotQueue, lifeVoiceBotConsumerService, {
            autoAck: true,
        });
        // health renewal tagging failed
        await rabbitMqClient.consumer(
            Constants.QUEUE_CONFIG.healthRenewalTaggingFailedQueue,
            healthRenewalTaggingFailedConsumerService,
            {
                exchangeName: Constants.QUEUE_CONFIG.healthRenewalTaggingFailedExchange,
                routingKey: Constants.QUEUE_CONFIG.healthRenewalTaggingFailedRoutingKey,
            },
        );
        // life lead
        await rabbitMqClient.consumer(Constants.QUEUE_CONFIG.lifeRenewalLeadPushLmwQueue, lifeLeadConsumerService, {
            exchangeName: Constants.QUEUE_CONFIG.lifeRenewalLeadPushLmwExchange,
            routingKey: Constants.QUEUE_CONFIG.lifeRenewalLeadPushLmwRoutingKey,
            skipDlq: true,
        });
        // B2B customer communication consumer
        await rabbitMqClient.consumer(
            Constants.QUEUE_CONFIG.b2bCustomerCommunicationQueue,
            motorB2BCustomerCommunicationConsumerService,
            {
                exchangeName: Constants.QUEUE_CONFIG.b2bCustomerCommunicationExchange,
                routingKey: Constants.QUEUE_CONFIG.b2bCustomerCommunicationRoutingKey,
            },
        );
        await rabbitMqClient.dlqConsumer(
            Constants.QUEUE_CONFIG.b2bCustomerCommunicationDLQ,
            motorB2BCustomerCommunicationConsumerService,
            slackNotify,
        );
        // motor advanced bot (arrow-head) quotes consumers
        await rabbitMqClient.consumer(
            Constants.QUEUE_CONFIG.motorAdvancedBotQuotesQueue,
            motorAdvancedBotQuotesConsumerService,
            {
                exchangeName: Constants.QUEUE_CONFIG.motorAdvancedBotQuotesExchange,
                routingKey: Constants.QUEUE_CONFIG.motorAdvancedBotQuotesRoutingKey,
            },
        );
        await rabbitMqClient.dlqConsumer(
            Constants.QUEUE_CONFIG.motorAdvancedBotQuotesDLQ,
            motorAdvancedBotQuotesConsumerService,
            slackNotify,
        );
        return rabbitMqClient;
    },
    inject: [
        QueueLogService,
        HealthLeadService,
        SlackNotify,
        MotorLeadService,
        SMELeadService,
        MotorOfflineSyncService,
        HealthOfflineSyncService,
        PushNotificationService,
        CommunicationConsumerService,
        MotorB2BCustomerCommunicationConsumerService,
        InsurerOfflineLinkAutoGeneration,
        ContactUpdateConsumerService,
        RenewalNoticeMotorAPIService,
        LifePersistencyIntegrationConsumerService,
        LifeVoiceBotConsumerService,
        HealthRenewalTaggingFailedConsumerService,
        LifeLeadConsumerService,
        MotorPypParsingService,
        PolicyDocumentSyncConsumerService,
        MotorAdvancedBotQuotesConsumerService,
    ],
};
