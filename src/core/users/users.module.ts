import { Module } from "@nestjs/common";
import { UsersService } from "./services/users.service";
import { MongooseModule } from "@nestjs/mongoose";
import { Users, UsersModel } from "./schema/users.schema";
import { UsersRepository } from "./repositories/users.repository";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { UsersController } from "./users.controller";
import { ApiLogService } from "src/common/inboundLog/apiLog.service";
import { ApiLog, ApiLogModel } from "src/common/inboundLog/apiLog.schema";
import { ConfigRepository } from "../common/repositories/config.repository";
import { Config, ConfigModel } from "../common/schema/config.schema";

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
        MongooseModule.forFeatureAsync(
            [
                {
                    name: ApiLog.name,
                    useFactory: () => {
                        return ApiLogModel;
                    },
                },
            ],
            Constants.LOG_DB_NAME,
        ),
        MongooseModule.forFeatureAsync(
            [
                {
                    name: Users.name,
                    useFactory: () => {
                        return UsersModel;
                    },
                },
            ],
            Constants.MAIN_DB_NAME,
        ),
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
    ],
    controllers: [UsersController],
    providers: [
        UsersService,
        UsersRepository,
        ThirdPartyUtility,
        ThirdPartyApiLogService,
        ApiLogService,
        ConfigRepository,
    ],
    exports: [UsersService],
})
export class UsersModule {}
