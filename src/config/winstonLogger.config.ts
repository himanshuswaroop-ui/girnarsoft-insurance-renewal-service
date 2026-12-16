import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { WinstonModuleOptions, WinstonModuleOptionsFactory } from "nest-winston";
import * as winston from "winston";

@Injectable()
export class WinstonConfigService implements WinstonModuleOptionsFactory {
    private level: any = [];
    private levels = {
        error: 0,
        warn: 1,
        info: 2,
        http: 3,
        debug: 4,
    };

    constructor(private configService: ConfigService) {
        this.level = this.configService.get<string>("LOGGER_LEVEL");
    }

    createWinstonModuleOptions(): WinstonModuleOptions {
        const fetchLevel = () => {
            return this.level;
        };

        const colors = {
            error: "red",
            warn: "yellow",
            info: "green",
            http: "magenta",
            debug: "white",
        };

        winston.addColors(colors);

        const format = winston.format.combine(
            winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss:ms" }),
            // winston.format.colorize({ all: true }),
            winston.format.splat(),
            winston.format.metadata({ fillExcept: ["message", "level", "timestamp", "label"] }),
            winston.format.json(),
            winston.format.errors({ stack: true }),
            // winston.format.printf(
            //     (info) => `${info.timestamp} ${info.level}: ${info.message}`,
            // ),
            winston.format.printf(({ timestamp, level, message, ...metadata }) => {
                const msg = { timestamp, level, message, ...metadata };
                switch (level) {
                    case "error":
                        return `\u001b[31m${JSON.stringify(msg)}\u001b[39m`;
                    case "info":
                        return `\u001b[32m${JSON.stringify(msg)}\u001b[39m`;
                    case "warn":
                        return `\u001b[33m${JSON.stringify(msg)}\u001b[39m`;
                    case "http":
                        return `\u001b[35m${JSON.stringify(msg)}\u001b[39m`;
                    case "debug":
                        return `\u001b[37m${JSON.stringify(msg)}\u001b[39m`;
                    default:
                        return JSON.stringify(msg);
                }
            }),
        );

        const transports = [
            new winston.transports.Console(),
            new winston.transports.File({
                filename: "logs/error.log",
                level: "error",
            }),
            new winston.transports.File({
                filename: "logs/service.log",
            }),
        ];

        return {
            level: fetchLevel(),
            levels: this.levels,
            format,
            transports,
        };
    }
}
