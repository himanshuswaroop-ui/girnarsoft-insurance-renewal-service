import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TypeOrmModule, TypeOrmModuleOptions } from "@nestjs/typeorm";
import { ConfigModule, ConfigService } from "@nestjs/config";
import LogMongooseConfigService from "./logMongooseConfigService";
import { Constants } from "../constants/constants";
import { RedisCacheModule } from "./redisCache.module";
import MainMongooseConfigService from "./mainMongooseConfigService";
import ItmsOrmConfigService from "./itmsOrmConfigService";
@Module({
    imports: [
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            connectionName: Constants.MAIN_DB_NAME,
            useFactory: MainMongooseConfigService,
            inject: [ConfigService],
        }),
        MongooseModule.forRootAsync({
            imports: [ConfigModule],
            connectionName: Constants.LOG_DB_NAME,
            useFactory: LogMongooseConfigService,
            inject: [ConfigService],
        }),
        TypeOrmModule.forRootAsync({
            imports: [ConfigModule],
            useFactory: ItmsOrmConfigService,
            inject: [ConfigService],
        }),
        // To be enabled when we enable caching in this service
        RedisCacheModule,
    ],
    controllers: [],
    providers: [],
    exports: [],
})
export class DatabaseModule {}
