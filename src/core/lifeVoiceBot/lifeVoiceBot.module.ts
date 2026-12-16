import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ThirdPartyApiLogModule } from "src/common/outboundLog/thirdPartyApiLog.module";
import { Constants } from "src/config/constants/constants";
import { TblInsLifeTickets } from "src/sql/entities/TblInsLifeTickets";
import { TblInsLifeTicketsPaymentReminder } from "src/sql/entities/TblInsLifeTicketsPaymentReminder";
import { ConfigRepository } from "../common/repositories/config.repository";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "../common/services/whatsAppCommunication.service";
import { EncryptionService } from "../common/services/encryption.service";
import { UTMTrackerModule } from "../utmTracker/utmTracker.module";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { LifeVoiceBotController } from "./controllers/lifeVoiceBot.controller";
import { LifeVoiceBotRepository } from "./repositories/lifeVoiceBot.repository";
import { LifeVoiceBot, LifeVoiceBotModel } from "./schema/lifeVoiceBot.schema";
import { LifeVoiceBotConsumerService } from "./services/lifeVoiceBotConsumer.service";
import { LifeVoiceBotService } from "./services/lifeVoiceBot.service";

const mainDbModels = [
    {
        name: LifeVoiceBot.name,
        useFactory: () => LifeVoiceBotModel,
    },
    {
        name: Config.name,
        useFactory: () => ConfigModel,
    },
];

@Module({
    imports: [
        MongooseModule.forFeatureAsync([...mainDbModels], Constants.MAIN_DB_NAME),
        TypeOrmModule.forFeature([TblInsLifeTickets, TblInsLifeTicketsPaymentReminder]),
        ThirdPartyApiLogModule,
        UTMTrackerModule,
    ],
    controllers: [LifeVoiceBotController],
    providers: [
        LifeVoiceBotRepository,
        LifeVoiceBotConsumerService,
        LifeVoiceBotService,
        ThirdPartyUtility,
        EncryptionService,
        CommunicationAPIService,
        WhatsAppCommunicationService,
        ConfigRepository,
    ],
    exports: [LifeVoiceBotRepository, LifeVoiceBotConsumerService, LifeVoiceBotService],
})
export class LifeVoiceBotModule {}
