import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyApiLog } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { createTokenMiddleware } from "src/middlewares/authorize.middleware";
import ItmsPmsAPIService from "../common/services/itmsPmsAPI.service";
import DocumentAPIService from "../common/services/documentService.service";
import { VoiceBotController } from "./controllers/voicebot.controller";
import { VoiceBotHealthLeadModel, VoiceBotHealthPremium } from "./schema/voicebotHealthPremium.schema";
import { HealthPlanFeaturesModel, HealthPlanFeatures } from "./schema/healthPlanFeatures.schema";
import { VoiceBotMotorPremiumModel, VoiceBotMotorPremium } from "./schema/voicebotMotorPremium.schema";
import { VoiceBotCohortModel, VoiceBotCohort } from "./schema/voicebotCohort.schema";
import { VoiceBotHealthPremiumRepository } from "./repositories/voicebotHealthPremium.repository";
import { HealthPlanFeaturesRepository } from "./repositories/healthPlanFeatures.repository";
import { VoiceBotMotorPremiumRepository } from "./repositories/voicebotMotorPremium.repository";
import { VoiceBotCohortRepository } from "./repositories/voicebotCohort.repository";
import { VoiceBotHealthLeadService } from "./services/voiceBotHealthPremium.service";
import { HealthPlanFeaturesService } from "./services/healthPlanFeatures.service";
import { VoiceBotMotorPremiumService } from "./services/voicebotMotor.service";
import { VoiceBotCohortService } from "./services/voicebotCohort.service";
import { HealthQuoteEngineService } from "../common/services/HealthQuoteEngine.service";
import { HealthLeadModule } from "../healthLead/healthLead.module";
import { MotorLeadModule } from "../motorLead/motorLead.module";
import { MotorLmwApiService } from "../common/services/motorLmwApi.service";
import { VoiceBotMotorLeadService } from "./services/voiceBotMotorPremium.service";
import { MotorQuotesMiddlewareService } from "../common/services/motorQuotesMiddlewareService";
import MasterService from "../common/services/master.service";
import { BrokerageServiceAPIService } from "../common/services/brokerageServiceAPI.service";
import { HealthRenewalLmsApiService } from "../common/services/healthRenewalLmsApi.service";
import { UlmsService } from "../common/services/ulms.service";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: VoiceBotHealthPremium.name,
                    useFactory: () => {
                        return VoiceBotHealthLeadModel;
                    },
                },
                {
                    name: HealthPlanFeatures.name,
                    useFactory: () => {
                        return HealthPlanFeaturesModel;
                    },
                },
                {
                    name: VoiceBotMotorPremium.name,
                    useFactory: () => {
                        return VoiceBotMotorPremiumModel;
                    },
                },
                {
                    name: VoiceBotCohort.name,
                    useFactory: () => {
                        return VoiceBotCohortModel;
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
        HealthLeadModule,
        MotorLeadModule,
    ],
    controllers: [VoiceBotController],
    providers: [
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        ItmsPmsAPIService,
        DocumentAPIService,
        VoiceBotHealthPremiumRepository,
        VoiceBotCohortRepository,
        HealthPlanFeaturesRepository,
        VoiceBotMotorPremiumRepository,
        VoiceBotHealthLeadService,
        VoiceBotCohortService,
        HealthPlanFeaturesService,
        HealthQuoteEngineService,
        VoiceBotMotorPremiumService,
        VoiceBotMotorLeadService,
        MotorLmwApiService,
        MotorQuotesMiddlewareService,
        MasterService,
        BrokerageServiceAPIService,
        HealthRenewalLmsApiService,
        UlmsService,
    ],
    exports: [],
})
export class VoiceBotModule {
    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply(createTokenMiddleware(["super_admin", "admin", "business_team"]).use)
            .forRoutes(
                { path: "voicebot/v1/health/upload", method: RequestMethod.POST },
                { path: "voicebot/v1/health/upload-health-plan-features", method: RequestMethod.POST },
                { path: "voicebot/v1/motor/upload", method: RequestMethod.POST },
                { path: "voicebot/v1/health/uploadCohort", method: RequestMethod.POST },
                { path: "voicebot/v1/motor/uploadCohort", method: RequestMethod.POST },
            );
    }
}
