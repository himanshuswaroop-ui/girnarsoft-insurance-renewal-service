import { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { ConfigService } from "@nestjs/config";
import { TblTicketInsuranceUcd } from "src/sql/entities/TblTicketInsuranceUcd";
import * as path from "path";

const ItmsOrmConfigService = async (configService: ConfigService): Promise<TypeOrmModuleOptions> => {
    return {
        type: "mysql",
        host: configService.get<string>("ITMS_DB_HOST"),
        port: parseInt(configService.get<string>("ITMS_DB_PORT"), 10) || 3306,
        username: configService.get<string>("ITMS_DB_USERNAME"),
        password: configService.get<string>("ITMS_DB_PASSWORD"),
        database: configService.get<string>("ITMS_DB_NAME"),
        entities: [__dirname + "/../../sql/entities/*{.ts,.js}"],
        retryAttempts: 10,
        logging: false,
        debug: false,
    };
};

export default ItmsOrmConfigService;
