import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { Module } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MongooseModule } from "@nestjs/mongoose";
import { LeadPushReportController } from "./leadPushReport.controller";
import { MotorLeadPushReportService } from "./services/motorLeadPushReport.service";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { LeadPushReport, LeadPushReportModel } from "./schema/leadPushReport.schema";
import { HealthLeadPushReportService } from "./services/healthLeadPushReport.service";
import { MotorLeadModule } from "../motorLead/motorLead.module";
import { HealthLeadModule } from "../healthLead/healthLead.module";
import { LeadPushReportRepository } from "./repositories/leadPushReport.repository";
import { ConfigRepository } from "../common/repositories/config.repository";
import { LeadPushAlertService } from "./services/leadPushAlert.service";
import { LeadPushAlertController } from "./leadPushAlert.controller";
import { LeadPushAlert, LeadPushAlertModel } from "./schema/leadPushAlert.schema";
import { LeadPushAlertRepository } from "./repositories/leadPushAlert.repository";
import DocumentAPIService from "../common/services/documentService.service";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";
import { CommunicationConfigRepository } from "../common/repositories/communicationConfig.repository";
import { CommunicationConfig, CommunicationConfigModel } from "../common/schema/communicationConfig.schema";
import { ItmsModule } from "../itms/itms.module";

const mainDbModels = [
    {
        name: LeadPushReport.name,
        useFactory: () => LeadPushReportModel,
    },
    {
        name: Config.name,
        useFactory: () => ConfigModel,
    },
    {
        name: LeadPushAlert.name,
        useFactory: () => LeadPushAlertModel,
    },
    {
        name: CommunicationConfig.name,
        useFactory: () => CommunicationConfigModel,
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
        MotorLeadModule,
        HealthLeadModule,
        ItmsModule,
    ],
    controllers: [LeadPushReportController, LeadPushAlertController],
    providers: [
        MotorLeadPushReportService,
        HealthLeadPushReportService,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        LeadPushReportRepository,
        ConfigRepository,
        LeadPushAlertService,
        LeadPushAlertRepository,
        DocumentAPIService,
        CommunicationAPIService,
        CommunicationConfigRepository,
    ],
    exports: [],
})
export class ReportModule {}
