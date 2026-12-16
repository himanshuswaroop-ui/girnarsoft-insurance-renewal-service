import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { RedisCacheModule } from "src/config/database/redisCache.module";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ItmsUtilsService } from "../common/services/itmsUtilsService";
import { UtmTrackerRepository } from "./repositories/utmTracker.repository";
import { UtmTracker, UtmTrackerModel } from "./schema/utmTracker.schema";
import { UTMTrackerService } from "./services/utmTracker.service";
import { UtmTrackerController } from "./utmTracker.controller";
import { B2BMotorRenewalPaymentDetailsService } from "./services/b2bMotorRenewalPaymentDetails.service";
import { UtmUrlShortUpdateService } from "./services/utmUrlShortUpdate.service";

const mainDbModels = [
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
        RedisCacheModule,
    ],
    controllers: [UtmTrackerController],
    providers: [
        UTMTrackerService,
        UtmTrackerRepository,
        ItmsUtilsService,
        ThirdPartyUtility,
        ThirdPartyApiLogService,
        B2BMotorRenewalPaymentDetailsService,
        UtmUrlShortUpdateService,
    ],
    exports: [UTMTrackerService],
})
export class UTMTrackerModule {}
