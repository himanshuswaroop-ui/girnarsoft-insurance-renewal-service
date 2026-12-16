import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { CommonController } from "./common.controller";
import { ConfigRepository } from "./repositories/config.repository";
import { Config, ConfigModel } from "./schema/config.schema";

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
    ],
    controllers: [CommonController],
    providers: [ThirdPartyUtility, ConfigRepository],
    exports: [ConfigRepository],
})
export class CommonModule {}
