import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { MotorOfflineBooking, MotorOfflineLinkModel } from "./schema/motorOfflineModule.schema";
import { MotorOfflineBookingService } from "./services/motorOfflineBooking.service";
import { MotorOfflineBookingRepository } from "./repositories/motorOfflineModule.repository";
import { ThirdPartyApiLog } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { MotorOfflineBookingController } from "./controllers/motorOfflineModule.controller";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { createTokenMiddleware } from "src/middlewares/authorize.middleware";
import ItmsApiV1Service from "../common/services/itmsV1ApiService";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: MotorOfflineBooking.name,
                    useFactory: () => {
                        return MotorOfflineLinkModel;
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
    controllers: [MotorOfflineBookingController],
    providers: [
        MotorOfflineBookingService,
        MotorOfflineBookingRepository,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        S3UtilityService,
        ItmsApiV1Service,
    ],
    exports: [],
})
export class MotorOfflineBookingModule {
    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply(createTokenMiddleware(["super_admin", "admin", "business_team"]).use)
            .forRoutes({ path: "/motor/offline/v1/offlineData", method: RequestMethod.GET });
    }
}
