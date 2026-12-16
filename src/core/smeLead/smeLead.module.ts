import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { SMELead, SMELeadModel } from "./schema/smeLead.schema";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { SMELeadController } from "./smeLead.controller";
import { SMELeadService } from "./services/smeLead.service";
import { SMELeadRepository } from "./repositories/smeLead.repository";
import { SMEFailedLeadRepository } from "./repositories/smeFailedLead.repository";
import { SMEDeadLetterLeadRepository } from "./repositories/smeDeadLetter.repository";
import { SMELeadLMWService } from "./services/smeLeadLMW.service";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ChannelPartnerAPIService } from "../common/services/channelPartnerAPI.service";
import { SMEFailedLead, SMEFailedLeadModel } from "./schema/smeFailedLead.schema";
import { SMEDeadLetter, SMEDeadLetterModel } from "./schema/smeDeadLetter.schema";
import { SMELeadReportService } from "./services/smeLeadReport.service";
import { createTokenMiddleware } from "src/middlewares/authorize.middleware";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: SMELead.name,
                    useFactory: () => {
                        return SMELeadModel;
                    },
                },
                {
                    name: SMEFailedLead.name,
                    useFactory: () => {
                        return SMEFailedLeadModel;
                    },
                },
                {
                    name: SMEDeadLetter.name,
                    useFactory: () => {
                        return SMEDeadLetterModel;
                    },
                },
                {
                    name: Config.name,
                    useFactory: () => {
                        return ConfigModel;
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
    ],
    controllers: [SMELeadController],
    providers: [
        SMELeadService,
        SMELeadLMWService,
        SMELeadRepository,
        SMEFailedLeadRepository,
        SMEDeadLetterLeadRepository,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        SMELeadReportService,
        ChannelPartnerAPIService,
    ],
    exports: [SMELeadService, SMELeadRepository],
})
export class SMELeadModule {
    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply(createTokenMiddleware(["super_admin", "admin", "business_team"]).use)
            .forRoutes(
                { path: "smeLead/v1/leads", method: RequestMethod.GET },
                { path: "smeLead/v1/failed-leads", method: RequestMethod.GET },
            );

        consumer
            .apply(createTokenMiddleware(["super_admin"]).use)
            .forRoutes({ path: "smeLead/v1/repush", method: RequestMethod.POST });
    }
}
