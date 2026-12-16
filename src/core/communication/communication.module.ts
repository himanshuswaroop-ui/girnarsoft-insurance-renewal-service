import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { CommunicationController } from "./controllers/communication.controller";
import { PartnerCommunicationService } from "./service/partner-communication.service";
import { HealthCustomerCommunicationService } from "./service/health-customer-communication.service";
import { MotorCustomerCommunicationService } from "./service/motor-customer-communication.service";
import { VoicebotHealthCustomerService } from "./service/voicebot-health-customer-comm.service";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { MotorLeadModule } from "../motorLead/motorLead.module";
import { ThirdPartyUtility } from "../../lib/thirdPartyUtility.lib";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { CommunicationConfig, CommunicationConfigModel } from "../common/schema/communicationConfig.schema";
import { CommunicationConfigRepository } from "../common/repositories/communicationConfig.repository";
import { CommonB2CCommunicationService } from "./service/common-b2c-communication.service";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { QueueLogService } from "src/common/queueLog/queueLog.service";
import { QueueLogModule } from "src/common/queueLog/queueLog.module";
import { HealthLeadModule } from "../healthLead/healthLead.module";
import { CommunicationConsumerService } from "./service/consumer-communication.service";
import { CommunicationsSMSRepository } from "./repositories/communication.sms.repository";
import { CommunicationSMSLeadModel, CommunicationsSMSLead } from "./schema/communication.sms.schema";
import { CommunicationsWhatsappRepository } from "./repositories/communication.whatsapp.repository";
import { CommunicationsWhatsappLead, CommunicationWhatsappLeadModel } from "./schema/communication.whatsapp.schema";
import { CommunicationEmailLeadModel, CommunicationsEmailLead } from "./schema/communication.email.schema";
import { CommunicationsEmailRepository } from "./repositories/communication.email.repository";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "../common/services/whatsAppCommunication.service";
import { CommunicationReportsService } from "./service/communication-reports.service";
import { ChannelPartnerAPIService } from "../common/services/channelPartnerAPI.service";
import { CommonB2BCommunicationsService } from "./service/common-b2b-communication.service";
import { PartnerEmailRepository } from "./repositories/partner.email.repository";
import { PartnerEmail, PartnerEmailModel } from "./schema/partner.email.schema";
import DocumentAPIService from "../common/services/documentService.service";
import { RenewalNoticeCommunicationService } from "./service/renewal-notice-communication.service";
import { EncryptionService } from "../common/services/encryption.service";
import { WhatsAppB2BCommunicationController } from "./controllers/whatsappb2bCommunication.controller";
import {
    WhatsAppB2BCommunicationLead,
    WhatsAppB2BCommunicationLeadModel,
} from "./schema/whatsappb2b.communication.schema";
import { WhatsappB2BCommunicationRepository } from "./repositories/whatsappb2b.communication.repository";
import { WhatsAppB2BCommunicationService } from "./service/whatsapp-b2b-communication.service";
import ItmsPmsAPIService from "../common/services/itmsPmsAPI.service";
import ItmsApiV1Service from "../common/services/itmsV1ApiService";
import { createTokenMiddleware } from "src/middlewares/authorize.middleware";
import { LmwApiService } from "../common/services/lmwApiService";
import { ItmsUtilsService } from "../common/services/itmsUtilsService";
import { AuthorizeMiddleware } from "src/middlewares/authorize.middleware";
import { RenewalChatbotAdvisorCommnicationRepository } from "./repositories/RenewalChatbotAdvisorCommnication.repository";
import {
    RenewalChatbotAdvisorCommnicationLead,
    RenewalChatbotAdvisorCommnicationLeadModel,
} from "./schema/renewalChatbotAdvisorCommunication.schema";
import {
    MotorB2BCustomerOutboxEvent,
    MotorB2BCustomerOutboxEventModel,
} from "./schema/motor.b2b.customer.outbox.event.schema";
import { MotorB2BCustomerOutboxEventRepository } from "./repositories/motor.b2b.customer.outbox.event.repository";
import { MotorB2BCustomerOutboxEventService } from "./service/motor.b2b.customer.outbox.event.service";
import {
    MotorB2BCustomerCommunication,
    MotorB2BCustomerCommunicationModel,
} from "./schema/motor.b2b.customer.communication.schema";
import { MotorB2BCustomerCommunicationRepository } from "./repositories/motor.b2b.customer.communication.repository";
import { MotorB2BCustomerCommunicationConsumerService } from "./service/motor.b2b.customer.communication.consumer.service";
import { ChatbotAdvisorConnectService } from "./service/chatbot-advisor-connect.service";
import { UTMTrackerModule } from "../utmTracker/utmTracker.module";
import { CommunicationReportsController } from "./controllers/communication-reports.controller";
import { RedisCacheModule } from "src/config/database/redisCache.module";
import { CommunicationUTMReportsService } from "./service/communication-utm-report.service";
import { MotorLmwApiService } from "../common/services/motorLmwApi.service";
import { PartnerVoicebotCommunicationService } from "./service/partner-voicebot-communication.service";
import { CustomerCommunicationService } from "./service/customer-communication.service";
import { VoicebotHealthCommunicationController } from "./controllers/voicebot-health-communication.controller";
import { VoicebotMotorCommunicationController } from "./controllers/voicebot-motor-communication.controller";
import { VoicebotMotorCustomerService } from "./service/voicebot-motor-customer-comm.service";
import { HealthLmwApiService } from "../common/services/healthLmwApi.service";
import { PartnerHealthCommunicationService } from "./service/partner-health-communication.service";
import { CustomerHealthCommunicationService } from "./service/customer-health-communication.service";
import { SmeCustomerCommunicationService } from "./service/sme-customer-communication.service";
import { SMELeadModule } from "../smeLead/smeLead.module";
import { SingleClickModule } from "../singleClick/singleClick.module";

const mainDbModels = [
    {
        name: CommunicationConfig.name,
        useFactory: () => CommunicationConfigModel,
    },
    {
        name: CommunicationsSMSLead.name,
        useFactory: () => CommunicationSMSLeadModel,
    },
    {
        name: CommunicationsWhatsappLead.name,
        useFactory: () => CommunicationWhatsappLeadModel,
    },
    {
        name: CommunicationsEmailLead.name,
        useFactory: () => CommunicationEmailLeadModel,
    },
    {
        name: PartnerEmail.name,
        useFactory: () => PartnerEmailModel,
    },
    {
        name: WhatsAppB2BCommunicationLead.name,
        useFactory: () => WhatsAppB2BCommunicationLeadModel,
    },
    {
        name: RenewalChatbotAdvisorCommnicationLead.name,
        useFactory: () => RenewalChatbotAdvisorCommnicationLeadModel,
    },
    {
        name: MotorB2BCustomerOutboxEvent.name,
        useFactory: () => MotorB2BCustomerOutboxEventModel,
    },
    {
        name: MotorB2BCustomerCommunication.name,
        useFactory: () => MotorB2BCustomerCommunicationModel,
    },
];

const logDbModels = [
    {
        name: ThirdPartyApiLog.name,
        useFactory: () => ThirdPartyApiLogModel,
    },
];

@Module({
    imports: [
        MongooseModule.forFeatureAsync([...mainDbModels], Constants.MAIN_DB_NAME),
        MongooseModule.forFeatureAsync([...logDbModels], Constants.LOG_DB_NAME),
        HealthLeadModule,
        SMELeadModule,
        MotorLeadModule,
        QueueLogModule,
        UTMTrackerModule,
        RedisCacheModule,
        SingleClickModule,
    ],
    controllers: [
        CommunicationController,
        WhatsAppB2BCommunicationController,
        CommunicationReportsController,
        VoicebotHealthCommunicationController,
        VoicebotMotorCommunicationController,
    ],
    providers: [
        RenewalNoticeCommunicationService,
        PartnerCommunicationService,
        HealthCustomerCommunicationService,
        MotorCustomerCommunicationService,
        ThirdPartyApiLog,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        CommunicationConfig,
        CommunicationConfigRepository,
        CommonB2CCommunicationService,
        CommunicationConsumerService,
        CommunicationsSMSRepository,
        CommunicationsSMSLead,
        CommunicationsWhatsappRepository,
        CommunicationsWhatsappLead,
        CommunicationsEmailLead,
        CommunicationsEmailRepository,
        CommunicationAPIService,
        WhatsAppCommunicationService,
        CommunicationReportsService,
        CommunicationUTMReportsService,
        ChannelPartnerAPIService,
        CommonB2BCommunicationsService,
        WhatsappB2BCommunicationRepository,
        WhatsAppB2BCommunicationService,
        ItmsPmsAPIService,
        ItmsApiV1Service,
        EncryptionService,
        RenewalChatbotAdvisorCommnicationRepository,
        ChatbotAdvisorConnectService,
        PartnerEmailRepository,
        DocumentAPIService,
        LmwApiService,
        ItmsUtilsService,
        AuthorizeMiddleware,
        MotorLmwApiService,
        PartnerVoicebotCommunicationService,
        CustomerCommunicationService,
        VoicebotHealthCustomerService,
        VoicebotMotorCustomerService,
        HealthLmwApiService,
        PartnerHealthCommunicationService,
        CustomerHealthCommunicationService,
        SmeCustomerCommunicationService,
        MotorB2BCustomerOutboxEventRepository,
        MotorB2BCustomerOutboxEventService,
        MotorB2BCustomerCommunicationRepository,
        MotorB2BCustomerCommunicationConsumerService,
        {
            provide: RabbitMqClient,
            useFactory: async (queueLogService: QueueLogService) => {
                return RabbitMqClient.initialize(queueLogService);
            },
            inject: [QueueLogService],
        },
    ],
    exports: [
        CommunicationConsumerService,
        CommonB2BCommunicationsService,
        RenewalNoticeCommunicationService,
        MotorB2BCustomerCommunicationConsumerService,
    ],
})
export class CommunicationModule {
    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply(createTokenMiddleware(["super_admin", "admin", "business_team"]).use)
            .forRoutes(
                { path: "/whatsAppB2BCommunication/v1/motor/upload", method: RequestMethod.POST },
                { path: "/whatsAppB2BCommunication/v1/health/upload", method: RequestMethod.POST },
            );
    }
}
