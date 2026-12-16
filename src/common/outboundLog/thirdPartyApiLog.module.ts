import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "./thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "./thirdPartyApilog.service";
import { Constants } from "../../config/constants/constants";

@Module({
    imports: [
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
    controllers: [],
    providers: [ThirdPartyApiLogService],
    exports: [ThirdPartyApiLogService],
})
export class ThirdPartyApiLogModule {}
