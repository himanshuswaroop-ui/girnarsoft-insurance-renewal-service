import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { Module } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MongooseModule } from "@nestjs/mongoose";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ConfigRepository } from "../common/repositories/config.repository";
import { B2CLostRenewalsController } from "./controllers/b2cLostRenewals.controller";
import { B2CLostRenewalsService } from "./services/b2cLostRenewals.service";
import { MotorLeadModule } from "../motorLead/motorLead.module";
import { EncryptionService } from "../common/services/encryption.service";
import { BrokerageServiceAPIService } from "../common/services/brokerageServiceAPI.service";
import { B2CLostRenewalsRepository } from "./repositories/b2cLostRenewals.repository";
import { B2CLostRenewal, B2CLostRenewalsModel } from "./schema/b2cLostRenewals.schema";
import { UtmTracker, UtmTrackerModel } from "../utmTracker/schema/utmTracker.schema";
import { UTMTrackerModule } from "../utmTracker/utmTracker.module";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "../common/services/whatsAppCommunication.service";
import { AutoDbAPIService } from "../common/services/autoDbServiceAPI.service";
import { MotorLmwApiService } from "../common/services/motorLmwApi.service";
import { ItmsModule } from "../itms/itms.module";
import MotorLmsApiService from "../common/services/motorLmsApi.service";

const mainDbModels = [
    {
        name: Config.name,
        useFactory: () => ConfigModel,
    },
    {
        name: B2CLostRenewal.name,
        useFactory: () => B2CLostRenewalsModel,
    },
    {
        name: UtmTracker.name,
        useFactory: () => UtmTrackerModel,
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
        UTMTrackerModule,
        ItmsModule,
    ],
    controllers: [B2CLostRenewalsController],
    providers: [
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        ConfigRepository,
        B2CLostRenewalsService,
        EncryptionService,
        BrokerageServiceAPIService,
        B2CLostRenewalsRepository,
        CommunicationAPIService,
        WhatsAppCommunicationService,
        AutoDbAPIService,
        MotorLmwApiService,
        MotorLmsApiService,
    ],
    exports: [],
})
export class B2CLostRenewalsModule {}
