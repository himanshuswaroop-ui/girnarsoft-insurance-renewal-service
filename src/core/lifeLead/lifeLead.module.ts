import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ThirdPartyApiLogModule } from "src/common/outboundLog/thirdPartyApiLog.module";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ConfigRepository } from "../common/repositories/config.repository";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { MotorLmwApiService } from "../common/services/motorLmwApi.service";
import { LifeLeadController } from "./controllers/lifeLead.controller";
import { LifeLeadRepository } from "./repositories/lifeLead.repository";
import { LifeLead, LifeLeadModel } from "./schema/lifeLead.schema";
import { LifeLeadConsumerService } from "./services/lifeLeadConsumer.service";
import { LifeLeadLMWService } from "./services/lifeLeadLMW.service";
import { DSTAPIService } from "../common/services/dstAPI.service";
import { ChannelPartnerAPIService } from "../common/services/channelPartnerAPI.service";
import { EncryptionService } from "../common/services/encryption.service";
import SlackNotify from "../common/services/slackNotify.service";
import { QueueLogModule } from "src/common/queueLog/queueLog.module";
import { QueueLogService } from "src/common/queueLog/queueLog.service";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";

const mainDbModels = [
    {
        name: LifeLead.name,
        useFactory: () => LifeLeadModel,
    },
    {
        name: Config.name,
        useFactory: () => ConfigModel,
    },
];

@Module({
    imports: [
        MongooseModule.forFeatureAsync([...mainDbModels], Constants.MAIN_DB_NAME),
        ThirdPartyApiLogModule,
        QueueLogModule,
    ],
    controllers: [LifeLeadController],
    providers: [
        LifeLeadRepository,
        LifeLeadConsumerService,
        LifeLeadLMWService,
        MotorLmwApiService,
        ThirdPartyUtility,
        ConfigRepository,
        DSTAPIService,
        ChannelPartnerAPIService,
        EncryptionService,
        SlackNotify,
        {
            provide: RabbitMqClient,
            useFactory: async (queueLogService: QueueLogService) => {
                return RabbitMqClient.initialize(queueLogService);
            },
            inject: [QueueLogService],
        },
    ],
    exports: [LifeLeadRepository, LifeLeadConsumerService, LifeLeadLMWService],
})
export class LifeLeadModule {}
