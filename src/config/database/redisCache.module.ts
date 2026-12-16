import { CacheModule, Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import * as redisStore from "cache-manager-redis-store";
import { RedisCacheService } from "../../lib/redis.lib";

@Module({
    imports: [
        CacheModule.registerAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: async (configService: ConfigService) => ({
                store: redisStore,
                host: configService.get<string>("REDIS_DB_HOST"),
                port: configService.get<string>("REDIS_DB_PORT"),
                db: configService.get<string>("REDIS_DB_NAME_SPACE"),
                // db: "0",
                ttl: configService.get<number>("CACHE_TTL"),
            }),
        }),
    ],
    providers: [RedisCacheService],
    exports: [RedisCacheService],
})
export class RedisCacheModule {}
