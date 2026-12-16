import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MongoClient } from "mongodb";

// !!: This is temporary service to update url, this is not used in production

@Injectable()
export class UtmUrlShortUpdateService {
    public async updateUrl(limit: string): Promise<any> {
        // return Promise.resolve({ status: "success", data: "test" });
        const uri = Constants.URL_MONGO_CONN;
        // const uri = "";
        const client = new MongoClient(uri);
        const idArr = [];
        try {
            await client.connect();
            console.log("Connected to MongoDB");
            const limitVal = parseInt(limit, 10);
            const db = client.db("url_shortener"); // Replace with your database name
            const collection = db.collection("url_shortener");

            const cursor = collection
                .find({ originalUrl: { $regex: /^https:\/\/renewal\.insurancedekho\.com/ } })
                .sort({ _id: -1 })
                .limit(limitVal);

            while (await cursor.hasNext()) {
                const doc = await cursor.next();
                doc.originalUrl = doc.originalUrl.replace(
                    "//renewal.insurancedekho.com",
                    "//apirenewal.insurancedekho.com",
                );
                await collection.replaceOne({ _id: doc._id }, doc);
                console.log(`Updated document with _id: ${doc._id}`);
                idArr.push(doc._id);
            }
            return Promise.resolve({ status: "success", data: idArr });
        } catch (e) {
            console.log("Error in updating url", e);
            return Promise.reject(e);
        } finally {
            await client.close();
            console.log("MongoDB connection closed");
        }
    }
}
