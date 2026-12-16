import { Injectable } from "@nestjs/common";

@Injectable()
export class MongooseUtility {
    public static getDBConnectionString(
        host: string[],
        username: string,
        password: string,
        dbName: string,
        replicaSetName: string,
        authSource: string,
    ): string {
        let mongodbConnectionString = "";

        if (!authSource) {
            mongodbConnectionString = "mongodb://" + host.join() + "/" + dbName;
        } else {
            mongodbConnectionString =
                "mongodb://" +
                username +
                ":" +
                password +
                "@" +
                host.join() +
                "/" +
                dbName +
                "?ssl=false&authSource=" +
                authSource;

            if (replicaSetName) {
                mongodbConnectionString += "&replicaSet=" + replicaSetName;
            }
        }

        console.log(mongodbConnectionString);

        return mongodbConnectionString;
    }
}
