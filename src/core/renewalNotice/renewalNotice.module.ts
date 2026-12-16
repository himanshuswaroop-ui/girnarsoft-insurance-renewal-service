import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyApiLog } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { createTokenMiddleware } from "src/middlewares/authorize.middleware";
import { RenewalNotice, RenewalNoticeLinkModel } from "./schema/renewalNoticeModule.schema";
import { RenewalNoticeController } from "./controllers/renewalNoticeModule.controller";
import { RenewalNoticeRepository } from "./repositories/renewalNoticeModule.repository";
import { CommonFlowService } from "./services/commonFlow.service";
import { RenewalNoticePdfUploaderService } from "./services/renewalNoticeUploaderServices/renewalNoticePdfUploader.service";
import { RenewalNoticeSheetUploaderService } from "./services/renewalNoticeUploaderServices/renewalNoticeSheetUploader.service";
import { MotorRenewalNoticeService } from "./services/renewalNotice.motor.service";
import { HealthRenewalNoticeService } from "./services/renewalNotice.health.service";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { ConfigRepository } from "../common/repositories/config.repository";
import { ConfigModel } from "../common/schema/config.schema";
import { Config } from "aws-sdk";
import { RenewalNoticeSheetUploaderRepository } from "./repositories/renewalNoticeSheetUploader.repository";
import { RenewalNoticeSheet, RenewalNoticeSheetLinkModel } from "./schema/renewalNoticeSheetUploader.schema";
import { RenewalNoticeAlert, RenewalNoticeAlertModel } from "./schema/renewalNoticeAlert.schema";
import { RenewalNoticeReportsService } from "./services/renewalNoticeReports.service";
import { RenewalNoticeReportsController } from "./controllers/renewalNoticeReport.controller";
import { MotorLeadCount, MotorLeadCountModel } from "../motorLead/schema/motorLeadCounts.schema";
import { MotorLeadCountRepository } from "../motorLead/repositories/motorLeadCount.repository";
import { HealthLeadCount, HealthLeadCountModel } from "../healthLead/schema/healthLeadCounts.schema";
import { HealthLeadCountRepository } from "../healthLead/repositories/healthLeadCount.repository";
import ItmsApiV1Service from "../common/services/itmsV1ApiService";
import ItmsPmsAPIService from "../common/services/itmsPmsAPI.service";
import { RenewalNoticeCommunicationService } from "../communication/service/renewal-notice-communication.service";
import { CommunicationConfig, CommunicationConfigModel } from "../common/schema/communicationConfig.schema";
import { CommunicationConfigRepository } from "../common/repositories/communicationConfig.repository";
import { MotorLead, MotorLeadModel } from "../motorLead/schema/motorLead.schema";
import { MotorLeadRepository } from "../motorLead/repositories/motorLead.repository";
import { HealthLeadRepository } from "../healthLead/repositories/healthLead.repository";
import { HealthLead, HealthLeadModel } from "../healthLead/schema/healthLead.schema";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";
import { EncryptionService } from "../common/services/encryption.service";
import { RenewalNoticeAlertController } from "./controllers/renewalNoticeAlert.controller";
import { RenewalNoticeAlertRepository } from "./repositories/renewalNoticeAlert.repository";
import { RenewalNoticeAlertService } from "./services/renewalNoticeAlertService";
import DocumentAPIService from "../common/services/documentService.service";
import { MotorLmwApiService } from "../common/services/motorLmwApi.service";
import { RenewalNoticeMotorAPIService } from "./services/renewalNoticeMotorAPI.service";
import { BrokerageServiceAPIService } from "../common/services/brokerageServiceAPI.service";
import { BitlyModule } from "../bitly/bitly.module";

const mainDbModels = [
    {
        name: RenewalNotice.name,
        useFactory: () => RenewalNoticeLinkModel,
    },
    {
        name: RenewalNoticeSheet.name,
        useFactory: () => RenewalNoticeSheetLinkModel,
    },
    {
        name: Config.name,
        useFactory: () => ConfigModel,
    },
    {
        name: MotorLeadCount.name,
        useFactory: () => MotorLeadCountModel,
    },
    {
        name: HealthLeadCount.name,
        useFactory: () => HealthLeadCountModel,
    },
    {
        name: CommunicationConfig.name,
        useFactory: () => CommunicationConfigModel,
    },
    {
        name: MotorLead.name,
        useFactory: () => MotorLeadModel,
    },
    {
        name: HealthLead.name,
        useFactory: () => HealthLeadModel,
    },
    {
        name: RenewalNoticeAlert.name,
        useFactory: () => RenewalNoticeAlertModel,
    },
];

const logDbModels = [
    {
        name: ThirdPartyApiLog.name,
        useFactory: () => ConfigModel,
    },
];
@Module({
    imports: [
        MongooseModule.forFeatureAsync([...mainDbModels], Constants.MAIN_DB_NAME),
        MongooseModule.forFeatureAsync([...logDbModels], Constants.LOG_DB_NAME),
        BitlyModule,
    ],
    controllers: [RenewalNoticeController, RenewalNoticeReportsController, RenewalNoticeAlertController],
    providers: [
        CommonFlowService,
        MotorRenewalNoticeService,
        HealthRenewalNoticeService,
        RenewalNoticeRepository,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        RenewalNoticePdfUploaderService,
        RenewalNoticeSheetUploaderService,
        RenewalNoticePdfUploaderService,
        S3UtilityService,
        ConfigRepository,
        RenewalNoticeSheetUploaderRepository,
        RenewalNoticeReportsService,
        MotorLeadCountRepository,
        HealthLeadCountRepository,
        ItmsApiV1Service,
        ItmsPmsAPIService,
        MotorLeadRepository,
        HealthLeadRepository,
        CommunicationAPIService,
        EncryptionService,
        CommunicationConfigRepository,
        RenewalNoticeCommunicationService,
        RenewalNoticeAlertRepository,
        RenewalNoticeAlertService,
        DocumentAPIService,
        MotorLmwApiService,
        RenewalNoticeMotorAPIService,
        BrokerageServiceAPIService,
    ],
    exports: [RenewalNoticeRepository, RenewalNoticeMotorAPIService],
})
export class RenewalNoticeModule {
    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply(createTokenMiddleware(["super_admin", "admin", "business_team", "rn_uploader"]).use)
            .forRoutes({ path: "/renewalNotice/v1/upload", method: RequestMethod.GET });
    }
}
