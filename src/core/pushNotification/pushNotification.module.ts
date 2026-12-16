import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { QueueLogService } from "src/common/queueLog/queueLog.service";
import { Constants } from "src/config/constants/constants";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ConfigRepository } from "../common/repositories/config.repository";
import { Config, ConfigModel } from "../common/schema/config.schema";
import CaseListingService from "../common/services/caseListingService.service";
import FraudMitigationService from "../common/services/fraudMitigation.service";
import { PushNotificationRepository } from "./repositories/pushNotification.repository";
import { PushNotification, PushNotificationModel } from "./schema/pushNotification.schema";
import { PushNotificationService } from "./services/pushNotification.service";
import { QueueLogModule } from "src/common/queueLog/queueLog.module";
import { PushNotificationController } from "./pushNotification.controller";
import { PushNotificationDealer, PushNotificationDealerModel } from "./schema/pushNotificationDealers.schema";
import { PushNotificationDealerRepository } from "./repositories/pushNotificationDealers.repository";

@Module({
    imports: [
        QueueLogModule,
        MongooseModule.forFeatureAsync(
            [
                {
                    name: Config.name,
                    useFactory: () => {
                        return ConfigModel;
                    },
                },
                {
                    name: PushNotification.name,
                    useFactory: () => {
                        return PushNotificationModel;
                    },
                },
                {
                    name: PushNotificationDealer.name,
                    useFactory: () => {
                        return PushNotificationDealerModel;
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
    controllers: [PushNotificationController],
    providers: [
        PushNotificationService,
        ConfigRepository,
        CaseListingService,
        ThirdPartyUtility,
        ThirdPartyApiLogService,
        FraudMitigationService,
        PushNotificationRepository,
        PushNotificationDealerRepository,
        {
            provide: RabbitMqClient,
            useFactory: async (queueLogService: QueueLogService) => {
                return RabbitMqClient.initialize(queueLogService);
            },
            inject: [QueueLogService],
        },
    ],
    exports: [PushNotificationService],
})
export class PushNotificationModule {}
