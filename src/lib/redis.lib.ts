import { CACHE_MANAGER, Inject, Injectable } from "@nestjs/common";
import { Cache } from "cache-manager";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import crypto from "crypto";
import { ValidationUtility } from "./validationUtility.lib";

@Injectable()
export class RedisCacheService {
    constructor(
        @Inject(CACHE_MANAGER) private readonly cache: Cache,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    generateRedisKey(keyString: any, tableName = "", appendExtraKey = "") {
        keyString = typeof keyString === "object" ? JSON.stringify(keyString) : keyString;
        let hashVal = crypto.createHash("md5").update(keyString).digest("hex");

        if (!ValidationUtility.isEmpty(tableName)) {
            tableName = ValidationUtility.isEmpty(appendExtraKey) ? tableName : `${tableName}-${appendExtraKey}`;
        }
        hashVal = ValidationUtility.isEmpty(tableName) ? hashVal : `${tableName}-${hashVal}`;

        // console.log("key:- ", hashVal);
        return hashVal;
    }

    async get(key: string) {
        try {
            const data = await this.cache.get(key);
            if (ValidationUtility.isEmpty(data)) {
                return Promise.resolve({});
            }
            this.logger.info(" RedisCacheService ~ served from redis key:", { key });
            return Promise.resolve(data);
        } catch (err) {
            return Promise.resolve({});
        }
    }

    async set(key: string, value: any, ttl = 0) {
        try {
            const redisOptions: any = {};
            if (ttl) {
                redisOptions.ttl = ttl;
            }
            const redisResp: any = await this.cache.set(key, value, redisOptions);
            this.logger.info(" RedisCacheService ~ set ~ response:", { redisResp });
            return true;
        } catch (err) {
            console.log(err);
            return true;
        }
    }

    async setIfAbsent(key: string, value: any, ttl: number): Promise<boolean> {
        try {
            const redisClient = (this.cache as any).store.getClient();
            const redisResp = await new Promise<string | null>((resolve, reject) => {
                redisClient.set(
                    key,
                    JSON.stringify(value),
                    "EX",
                    ttl,
                    "NX",
                    (err: Error | null, response: string | null) => {
                        if (err) {
                            reject(err);
                            return;
                        }
                        resolve(response);
                    },
                );
            });
            return redisResp === "OK";
        } catch (err) {
            this.logger.error("RedisCacheService ~ setIfAbsent ~ err:", { key, err });
            // Preserve API availability if Redis is unavailable; the consumer still deduplicates.
            return true;
        }
    }
}
