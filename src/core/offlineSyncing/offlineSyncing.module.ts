import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { HealthOfflineModel, HealthOfflineSync } from "./schema/health.schema";
import { HealthOfflineSyncService } from "./services/health.service";
import { HealthOfflineSyncRepository } from "./repositories/health.repository";
import { MotorOfflineModel, MotorOfflineSync } from "./schema/motor.schema";
import { MotorOfflineSyncService } from "./services/motor.service";
import { MotorOfflineSyncRepository } from "./repositories/motor.repository";
import { ThirdPartyApiLog } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { OfflineSyncingController } from "./controllers/offlineSyncing.controller";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { QueueLogService } from "src/common/queueLog/queueLog.service";
import { QueueLogModule } from "src/common/queueLog/queueLog.module";
import { HealthRenewalLmsApiService } from "src/core/common/services/healthRenewalLmsApi.service";
import { HealthLeadRepository } from "src/core/healthLead/repositories/healthLead.repository";
import { HealthLead, HealthLeadModel } from "../healthLead/schema/healthLead.schema";
import { MotorLead, MotorLeadModel } from "../motorLead/schema/motorLead.schema";
import { MotorLeadRepository } from "../motorLead/repositories/motorLead.repository";
import { MotorLmwApiService } from "../common/services/motorLmwApi.service";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: HealthOfflineSync.name,
                    useFactory: () => {
                        return HealthOfflineModel;
                    },
                },
                {
                    name: MotorOfflineSync.name,
                    useFactory: () => {
                        return MotorOfflineModel;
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
    ],
    controllers: [OfflineSyncingController],
    providers: [
        HealthOfflineSyncService,
        HealthOfflineSyncRepository,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        MotorOfflineSyncService,
        MotorOfflineSyncRepository,
        HealthRenewalLmsApiService,
        HealthLeadRepository,
        MotorLeadRepository,
        MotorLmwApiService,
        {
            provide: RabbitMqClient,
            useFactory: async (queueLogService: QueueLogService) => {
                return RabbitMqClient.initialize(queueLogService);
            },
            inject: [QueueLogService],
        },
    ],
    exports: [HealthOfflineSyncService, MotorOfflineSyncService],
})
export class OfflineSyncModule {}
