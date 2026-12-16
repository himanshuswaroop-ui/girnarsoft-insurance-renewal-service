import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { SingleClickController } from "./singleClick.controller";
import { SingleClickService } from "./services/singleClick.service";
import { ThirdPartyApiLog } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ConfigRepository } from "../common/repositories/config.repository";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { IfmServiceApi } from "../common/services/ifmServiceApi";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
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
    controllers: [SingleClickController],
    providers: [SingleClickService, ThirdPartyApiLogService, ThirdPartyUtility, ConfigRepository, IfmServiceApi],
    exports: [SingleClickService],
})
export class SingleClickModule {}
