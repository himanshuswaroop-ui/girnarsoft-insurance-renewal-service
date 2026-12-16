import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { BitlyLink, BitlyLinkModel } from "./schema/bitly.schema";
import { BitlyController } from "./controllers/bitly.controller";
import { BitlyService } from "./services/bitly.service";
import { BitlyRepository } from "./repositories/bitly.repository";
import { ThirdPartyApiLog } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { createTokenMiddleware } from "src/middlewares/authorize.middleware";
import { BitlyHealthService } from "./services/bitly.health.service";
import ItmsPmsAPIService from "../common/services/itmsPmsAPI.service";
import { BitlySheets, BitlySheetsModel } from "./schema/bitly-sheets.schema";
import { BitlySheetRepository } from "./repositories/bitly-sheets.repository";
import DocumentAPIService from "../common/services/documentService.service";
import { BitlyReportService } from "./services/bitly-report.service";
import { InsurerOfflineLinkAutoGeneration } from "./services/insurer-offline-link-autogen.service";
import { HealthLead, HealthLeadModel } from "../healthLead/schema/healthLead.schema";
import { HealthLeadRepository } from "../healthLead/repositories/healthLead.repository";
import { MotorLead, MotorLeadModel } from "../motorLead/schema/motorLead.schema";
import { MotorLeadRepository } from "../motorLead/repositories/motorLead.repository";
import SlackNotify from "../common/services/slackNotify.service";
import { BitlyCountReportController } from "./controllers/bitlyCountReport.controller";
import { BitlyCountReportService } from "./services/bitlyCountReportService";
import { BitlyCountReportRepository } from "./repositories/bitlyCountReport.repository";
import { BitlyCountReport, BitlyCountReportModel } from "./schema/bitlyCountReport.schema";
import { ConfigRepository } from "../common/repositories/config.repository";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { ItmsModule } from "../itms/itms.module";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: BitlyLink.name,
                    useFactory: () => {
                        return BitlyLinkModel;
                    },
                },
                {
                    name: BitlySheets.name,
                    useFactory: () => {
                        return BitlySheetsModel;
                    },
                },
                {
                    name: HealthLead.name,
                    useFactory: () => {
                        return HealthLeadModel;
                    },
                },
                {
                    name: MotorLead.name,
                    useFactory: () => {
                        return MotorLeadModel;
                    },
                },
                {
                    name: BitlyCountReport.name,
                    useFactory: () => {
                        return BitlyCountReportModel;
                    },
                },
                {
                    name: Config.name,
                    useFactory: () => ConfigModel,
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
        ItmsModule,
    ],
    controllers: [BitlyController, BitlyCountReportController],
    providers: [
        BitlyService,
        BitlyRepository,
        BitlySheetRepository,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        BitlyHealthService,
        ItmsPmsAPIService,
        DocumentAPIService,
        BitlyReportService,
        InsurerOfflineLinkAutoGeneration,
        HealthLeadRepository,
        MotorLeadRepository,
        SlackNotify,
        BitlyCountReportService,
        BitlyCountReportRepository,
        ConfigRepository,
    ],
    exports: [InsurerOfflineLinkAutoGeneration, BitlyService],
})
export class BitlyModule {
    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply(createTokenMiddleware(["super_admin", "admin", "business_team", "bitly_user"]).use)
            .forRoutes({ path: "bitly/v1/upload", method: RequestMethod.POST });
    }
}
