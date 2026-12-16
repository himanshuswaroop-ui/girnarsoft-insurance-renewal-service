import { registerAs } from "@nestjs/config";

export const configuration = (): { port: number; NODE_ENV: string; MAIN_DB_HOST: string[] } => ({
    port: parseInt(process.env.PORT, 10) || 3000,
    NODE_ENV: process.env.NODE_ENV || "development",
    MAIN_DB_HOST: process.env.MAIN_DB_HOST.split(","),
});

export const mainDbConfig = registerAs("database", () => ({
    host: process.env.MAIN_DATABASE_HOST,
    port: process.env.MAIN_DATABASE_PORT || 5432,
}));

export const logDbConfig = registerAs("database", () => ({
    host: process.env.LOG_DB_HOST,
    port: process.env.LOG_DB_PORT || 5432,
}));

export const itmsDbConfig = registerAs("database", () => ({
    host: process.env.ITMS_DB_HOST,
    port: process.env.ITMS_DB_PORT || 3306,
}));
