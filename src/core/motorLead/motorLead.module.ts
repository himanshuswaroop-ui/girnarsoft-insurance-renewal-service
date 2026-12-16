import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import MasterService from "../common/services/master.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { EncryptionService } from "../common/services/encryption.service";
import { MotorLead, MotorLeadModel } from "./schema/motorLead.schema";
import { MotorFailedLead, MotorFailedLeadModel } from "./schema/motorFailedLead.schema";
import { MotorLeadService } from "./services/motorLead.service";
import { MotorLeadLMWService } from "./services/motorLeadLMW.service";
import { MotorLeadLMSService } from "./services/motorLeadLMS.service";
import { MotorLeadUlmsService } from "./services/motorLeadUlms.service";
import { MotorLeadRepository } from "./repositories/motorLead.repository";
import { MotorFailedLeadRepository } from "./repositories/motorFailedLead.repository";
import { Validator } from "class-validator";
import { ConfigRepository } from "../common/repositories/config.repository";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { MotorDeadLetterLeadRepository } from "./repositories/motorDeadLetter.repository";
import { MotorDeadLetter, MotorDeadLetterModel } from "./schema/motorDeadLetter.schema";
import { MotorLeadReportService } from "./services/motorLeadReport.service";
import { MotorLeadController } from "./motorLead.controller";
import { createTokenMiddleware } from "src/middlewares/authorize.middleware";
import { MotorLeadPosService } from "./services/motorLeadPos.service";
import { MotorLeadITMSService } from "./services/motorLeadITMS.service";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { MotorLeadCount, MotorLeadCountModel } from "./schema/motorLeadCounts.schema";
import { MotorLeadCountRepository } from "./repositories/motorLeadCount.repository";
import ItmsApiV1Service from "../common/services/itmsV1ApiService";
import { CommonB2BCommunicationsService } from "../communication/service/common-b2b-communication.service";
import { CommunicationConfigRepository } from "../common/repositories/communicationConfig.repository";
import { ChannelPartnerAPIService } from "../common/services/channelPartnerAPI.service";
import { CommunicationConfig, CommunicationConfigModel } from "../common/schema/communicationConfig.schema";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { QueueLogService } from "src/common/queueLog/queueLog.service";
import { QueueLogModule } from "src/common/queueLog/queueLog.module";
import ItmsPmsAPIService from "../common/services/itmsPmsAPI.service";
import { RenewalNotice, RenewalNoticeLinkModel } from "../renewalNotice/schema/renewalNoticeModule.schema";
import { RenewalNoticeRepository } from "../renewalNotice/repositories/renewalNoticeModule.repository";
import { MotorOfflineLeadDetails, MotorOfflineLeadDetailsModel } from "./schema/motorOfflineLeadDetails.schema";
import { MotorOfflineLeadDetailsRepository } from "./repositories/motorOfflineLeadDetails.repository";
import { RenewBuyMotorLeadAudit, RenewBuyMotorLeadAuditModel } from "./schema/renewBuyMotorLeadAudit.schema";
import { RenewBuyMotorLeadAuditRepository } from "./repositories/renewBuyMotorLeadAudit.repository";
import { BrokerageServiceAPIService } from "src/core/common/services/brokerageServiceAPI.service";
import { UlmsService } from "../common/services/ulms.service";
import { MotorLeadValidationService } from "./services/motorLeadValidation.service";
import { PolicyReaderAPI } from "../common/services/policyReaderAPI.service";
import { MotorLeadUtility } from "src/lib/motorLeadUtility.lib";
import { RedisCacheModule } from "src/config/database/redisCache.module";
import { B2bMotorRenewalCustomerPolicyDetailsService } from "./services/b2bMotorRenewalCustomerPolicyDetails.service";
import { B2bMotorRenewalGetOnlinePremiumService } from "./services/b2bMotorRenewalGetOnlinePremium.service";
import { MotorQuotesMiddlewareService } from "../common/services/motorQuotesMiddlewareService";
import { MotorLmwApiService } from "../common/services/motorLmwApi.service";
import { B2bMotorRenewalGetOnlineLinkService } from "./services/b2bMotorRenewalGetOnlineLink.service";
import { UTMTrackerModule } from "../utmTracker/utmTracker.module";
import { MotorLeadRenewBuyValidationService } from "./services/motorLead.RenewBuy.Validation.service";
import { MotorLeadReportRenewBuyService } from "./services/motorLeadReport.RenewBuy.service";
import { MotorPypParsingController } from "./motorPypParsing.controller";
import { MotorPypParsingService } from "./services/motorPypParsing.service";
import { MotorAdvancedBotQuotes, MotorAdvancedBotQuotesModel } from "./schema/motorAdvancedBotQuotes.schema";
import { MotorAdvancedBotQuotesRepository } from "./repositories/motorAdvancedBotQuotes.repository";
import { MotorAdvancedBotQuotesService } from "./services/motorAdvancedBotQuotes.service";
import { MotorAdvancedBotQuotesConsumerService } from "./services/motorAdvancedBotQuotesConsumer.service";
import { InsurerCsrConfigService } from "./services/insurerCsrConfig.service";
import { InsurerGarageCountAPIService } from "../common/services/insurerGarageCountAPI.service";
import { MotorLeadRecon, MotorLeadReconModel } from "./schema/motorLeadRecon.schema";
import { MotorLeadReconRepository } from "./repositories/motorLeadRecon.repository";
import { MotorLeadReconService } from "./services/motorLeadRecon.service";
import SlackNotify from "../common/services/slackNotify.service";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: MotorLead.name,
                    useFactory: () => {
                        return MotorLeadModel;
                    },
                },
                {
                    name: MotorFailedLead.name,
                    useFactory: () => {
                        return MotorFailedLeadModel;
                    },
                },
                {
                    name: Config.name,
                    useFactory: () => {
                        return ConfigModel;
                    },
                },
                {
                    name: MotorDeadLetter.name,
                    useFactory: () => {
                        return MotorDeadLetterModel;
                    },
                },
                {
                    name: MotorLeadCount.name,
                    useFactory: () => {
                        return MotorLeadCountModel;
                    },
                },
                {
                    name: MotorOfflineLeadDetails.name,
                    useFactory: () => {
                        return MotorOfflineLeadDetailsModel;
                    },
                },
                {
                    name: RenewBuyMotorLeadAudit.name,
                    useFactory: () => {
                        return RenewBuyMotorLeadAuditModel;
                    },
                },
                {
                    name: CommunicationConfig.name,
                    useFactory: () => CommunicationConfigModel,
                },
                {
                    name: RenewalNotice.name,
                    useFactory: () => RenewalNoticeLinkModel,
                },
                {
                    name: MotorAdvancedBotQuotes.name,
                    useFactory: () => MotorAdvancedBotQuotesModel,
                },
                {
                    name: MotorLeadRecon.name,
                    useFactory: () => MotorLeadReconModel,
                },
            ],
            Constants.MAIN_DB_NAME,
        ),
        MongooseModule.forFeatureAsync(
            [
                {
                    name: ThirdPartyApiLog.name,
                    useFactory: () => {
                        return ThirdPartyApiLogModel;
                    },
                },
            ],
            Constants.LOG_DB_NAME,
        ),
        QueueLogModule,
        RedisCacheModule,
        UTMTrackerModule,
    ],
    controllers: [MotorLeadController, MotorPypParsingController],
    providers: [
        MotorLeadService,
        MotorLeadLMWService,
        MotorLeadLMSService,
        MotorLeadUlmsService,
        MotorLeadRepository,
        MotorFailedLeadRepository,
        MotorDeadLetterLeadRepository,
        MasterService,
        ThirdPartyUtility,
        ThirdPartyApiLogService,
        ValidationUtility,
        EncryptionService,
        ThirdPartyApiLog,
        Validator,
        ConfigRepository,
        MotorLeadReportService,
        MotorLeadReportRenewBuyService,
        MotorLeadPosService,
        MotorLeadITMSService,
        S3UtilityService,
        MotorLeadCountRepository,
        MotorOfflineLeadDetailsRepository,
        RenewBuyMotorLeadAuditRepository,
        ItmsApiV1Service,
        CommonB2BCommunicationsService,
        ChannelPartnerAPIService,
        CommunicationConfigRepository,
        ItmsPmsAPIService,
        RenewalNoticeRepository,
        MotorLeadRenewBuyValidationService,
        BrokerageServiceAPIService,
        UlmsService,
        MotorLeadValidationService,
        PolicyReaderAPI,
        MotorLeadUtility,
        B2bMotorRenewalCustomerPolicyDetailsService,
        B2bMotorRenewalGetOnlinePremiumService,
        MotorQuotesMiddlewareService,
        MotorLmwApiService,
        B2bMotorRenewalGetOnlineLinkService,
        MotorPypParsingService,
        MotorAdvancedBotQuotesRepository,
        MotorAdvancedBotQuotesService,
        MotorAdvancedBotQuotesConsumerService,
        InsurerCsrConfigService,
        InsurerGarageCountAPIService,
        MotorLeadReconRepository,
        MotorLeadReconService,
        SlackNotify,
        {
            provide: RabbitMqClient,
            useFactory: async (queueLogService: QueueLogService) => {
                return RabbitMqClient.initialize(queueLogService);
            },
            inject: [QueueLogService],
        },
    ],
    exports: [
        MotorLeadService,
        MotorLeadLMWService,
        MotorLeadLMSService,
        MotorLeadPosService,
        MotorLeadRepository,
        B2bMotorRenewalGetOnlinePremiumService,
        B2bMotorRenewalGetOnlineLinkService,
        MotorPypParsingService,
        MotorAdvancedBotQuotesConsumerService,
    ],
})
export class MotorLeadModule {
    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply(createTokenMiddleware(["super_admin"]).use)
            .forRoutes({ path: "motorLead/v1/repush", method: RequestMethod.POST });
    }
}
