import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { HealthLeadService } from "./services/healthLead.service";
import { MongooseModule } from "@nestjs/mongoose";
import { HealthLead, HealthLeadModel } from "./schema/healthLead.schema";
import { HealthLeadRepository } from "./repositories/healthLead.repository";
import { HealthLeadLMWService } from "./services/healthLeadLMW.service";
import { HealthLeadLMSService } from "./services/healthLeadLMS.service";
import { HealthLeadRenewalLMSService } from "./services/healthLeadRenewalLMS.service";
import { HealthRenewalLmsApiService } from "../common/services/healthRenewalLmsApi.service";
import { Constants } from "src/config/constants/constants";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { HealthFailedLeadRepository } from "./repositories/healthFailedLeads.repository";
import { HealthFailedLead, HealthFailedLeadModel } from "./schema/healthFailedLead.schema";
import MasterService from "../common/services/master.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { EncryptionService } from "../common/services/encryption.service";
import { HealthLeadController } from "./healthlead.controller";
import SlackNotify from "../common/services/slackNotify.service";
import { HealthLeadAlertService } from "./services/healthLeadAlerts.service";
import { HealthLeadReportService } from "./services/healthLeadReport.service";
import { HealthDeadLetterLeadRepository } from "./repositories/healthDeadLetter.repository";
import { ConfigRepository } from "../common/repositories/config.repository";
import { HealthDeadLetter, HealthDeadLetterModel } from "./schema/healthDeadLetter.schema";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { HealthLeadRenewalNoticeService } from "./services/healthLeadRenewalNotice.service";
import { HealthLeadCount, HealthLeadCountModel } from "./schema/healthLeadCounts.schema";
import { HealthLeadCountRepository } from "./repositories/healthLeadCount.repository";
import { CommonB2BCommunicationsService } from "../communication/service/common-b2b-communication.service";
import { CommunicationConfigRepository } from "../common/repositories/communicationConfig.repository";
import { ChannelPartnerAPIService } from "../common/services/channelPartnerAPI.service";
import { CommunicationConfig, CommunicationConfigModel } from "../common/schema/communicationConfig.schema";
import { QueueLogModule } from "src/common/queueLog/queueLog.module";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { QueueLogService } from "src/common/queueLog/queueLog.service";
import ItmsPmsAPIService from "../common/services/itmsPmsAPI.service";
import { RenewalNoticeRepository } from "../renewalNotice/repositories/renewalNoticeModule.repository";
import { RenewalNotice, RenewalNoticeLinkModel } from "../renewalNotice/schema/renewalNoticeModule.schema";
import { HealthCustomerPolicyDetailsService } from "./services/healthCustomerPolicyDetails.service";
import { TypeOrmModule } from "@nestjs/typeorm";
import { TblInsHealthVisits } from "src/sql/entities/TblInsHealthVisits";
import { TblInsHealthVisitsCommunication } from "src/sql/entities/TblInsHealthVisitsCommunication";
import { RedisCacheModule } from "src/config/database/redisCache.module";
import { RenewBuyHealthLeadAudit, RenewBuyHealthLeadAuditModel } from "./schema/renewBuyHealthLeadAudit.schema";
import { RenewBuyHealthLeadAuditRepository } from "./repositories/renewBuyHealthLeadAudit.repository";
import { HealthLeadRenewBuyValidationService } from "./services/healthLead.RenewBuy.Validation.service";
import { HealthLeadReportRenewBuyService } from "./services/healthLeadReport.RenewBuy.service";
import {
    HealthRenewalTaggingFailed,
    HealthRenewalTaggingFailedModel,
} from "./schema/healthRenewalTaggingFailed.schema";
import { HealthRenewalTaggingFailedRepository } from "./repositories/healthRenewalTaggingFailed.repository";
import { HealthRenewalTaggingFailedConsumerService } from "./services/healthRenewalTaggingFailedConsumer.service";
import { HealthRenewalTaggingSheet, HealthRenewalTaggingSheetModel } from "./schema/healthRenewalTaggingSheet.schema";
import {
    HealthRenewalTaggingSheetInfo,
    HealthRenewalTaggingSheetInfoModel,
} from "./schema/healthRenewalTaggingSheetInfo.schema";
import { HealthRenewalTaggingSheetRepository } from "./repositories/healthRenewalTaggingSheet.repository";
import { HealthRenewalTaggingSheetInfoRepository } from "./repositories/healthRenewalTaggingSheetInfo.repository";
import { HealthRenewalTaggingService } from "./services/healthRenewalTagging.service";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";
import DocumentAPIService from "../common/services/documentService.service";
@Module({
    imports: [
        TypeOrmModule.forFeature([TblInsHealthVisits, TblInsHealthVisitsCommunication]),
        MongooseModule.forFeatureAsync(
            [
                {
                    name: HealthLead.name,
                    useFactory: () => {
                        return HealthLeadModel;
                    },
                },
                {
                    name: HealthFailedLead.name,
                    useFactory: () => {
                        return HealthFailedLeadModel;
                    },
                },
                {
                    name: HealthDeadLetter.name,
                    useFactory: () => {
                        return HealthDeadLetterModel;
                    },
                },
                {
                    name: HealthLeadCount.name,
                    useFactory: () => {
                        return HealthLeadCountModel;
                    },
                },
                {
                    name: Config.name,
                    useFactory: () => {
                        return ConfigModel;
                    },
                },
                {
                    name: CommunicationConfig.name,
                    useFactory: () => {
                        return CommunicationConfigModel;
                    },
                },
                {
                    name: RenewalNotice.name,
                    useFactory: () => {
                        return RenewalNoticeLinkModel;
                    },
                },
                {
                    name: RenewBuyHealthLeadAudit.name,
                    useFactory: () => {
                        return RenewBuyHealthLeadAuditModel;
                    },
                },
                {
                    name: HealthRenewalTaggingFailed.name,
                    useFactory: () => {
                        return HealthRenewalTaggingFailedModel;
                    },
                },
                {
                    name: HealthRenewalTaggingSheet.name,
                    useFactory: () => {
                        return HealthRenewalTaggingSheetModel;
                    },
                },
                {
                    name: HealthRenewalTaggingSheetInfo.name,
                    useFactory: () => {
                        return HealthRenewalTaggingSheetInfoModel;
                    },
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
    ],
    controllers: [HealthLeadController],
    providers: [
        HealthLeadService,
        HealthLeadLMWService,
        HealthLeadLMSService,
        HealthLeadRenewalLMSService,
        HealthRenewalLmsApiService,
        HealthLeadRepository,
        HealthFailedLeadRepository,
        HealthDeadLetterLeadRepository,
        ConfigRepository,
        MasterService,
        ThirdPartyUtility,
        ItmsPmsAPIService,
        ThirdPartyApiLogService,
        ValidationUtility,
        EncryptionService,
        ThirdPartyApiLog,
        SlackNotify,
        HealthLeadAlertService,
        HealthLeadReportService,
        HealthLeadReportRenewBuyService,
        HealthLeadRenewalNoticeService,
        HealthLeadCountRepository,
        CommonB2BCommunicationsService,
        CommunicationConfigRepository,
        ChannelPartnerAPIService,
        RenewalNoticeRepository,
        HealthCustomerPolicyDetailsService,
        HealthLeadRenewBuyValidationService,
        RenewBuyHealthLeadAuditRepository,
        HealthRenewalTaggingFailedRepository,
        HealthRenewalTaggingFailedConsumerService,
        HealthRenewalTaggingSheetRepository,
        HealthRenewalTaggingSheetInfoRepository,
        HealthRenewalTaggingService,
        CommunicationAPIService,
        DocumentAPIService,
        {
            provide: RabbitMqClient,
            useFactory: async (queueLogService: QueueLogService) => {
                return RabbitMqClient.initialize(queueLogService);
            },
            inject: [QueueLogService],
        },
    ],
    exports: [
        HealthLeadService,
        HealthLeadLMWService,
        HealthLeadLMSService,
        SlackNotify,
        HealthLeadRepository,
        HealthRenewalTaggingFailedConsumerService,
    ],
})
export class HealthLeadModule {}
