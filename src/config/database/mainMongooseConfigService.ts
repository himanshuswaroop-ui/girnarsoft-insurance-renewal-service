import { ConfigService } from "@nestjs/config";
import { MongooseUtility } from "src/lib/mongooseUtility.lib";

const MainMongooseConfigService = async function (configService: ConfigService): Promise<{
    uri: string;
    useNewUrlParser: boolean;
    connectTimeoutMS: number;
    autoIndex: boolean;
    socketTimeoutMS: number;
    useUnifiedTopology: boolean;
    useFindAndModify: boolean;
}> {
    const host = configService.get<string>("MAIN_DB_HOST").split(",");
    const username = configService.get<string>("MAIN_DB_USERNAME");
    const password = configService.get<string>("MAIN_DB_PASSWORD");
    const dbName = configService.get<string>("MAIN_DB_NAME");
    const authSource = configService.get<string>("MAIN_DB_AUTHSOURCE");
    const replicaSetName = configService.get<string>("MAIN_DB_REPLICASETNAME");

    return {
        uri: MongooseUtility.getDBConnectionString(host, username, password, dbName, replicaSetName, authSource),
        useNewUrlParser: true,
        connectTimeoutMS: 3600000,
        autoIndex: true,
        socketTimeoutMS: 3600000,
        useUnifiedTopology: true,
        useFindAndModify: false,
    };
};

export default MainMongooseConfigService;
