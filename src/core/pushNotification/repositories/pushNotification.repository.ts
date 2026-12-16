import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { PushNotification, PushNotificationDocument } from "../schema/pushNotification.schema";

@Injectable()
export class PushNotificationRepository {
    constructor(@InjectModel(PushNotification.name) private pushNotificationModel: Model<PushNotificationDocument>) {}

    async insertOrUpdateDocument<ConditionObj, UpdateObj>(filter: ConditionObj, data: UpdateObj) {
        try {
            const update = {
                $set: data,
            };
            const options = { upsert: true, new: true, setDefaultsOnInsert: true };

            const result = await this.pushNotificationModel.findOneAndUpdate(filter, update, options).exec();
            return Promise.resolve(result);
        } catch (err) {
            console.error("PushNotificationRepository ~ insertOrUpdateDocument ~ err:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("PNR001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
