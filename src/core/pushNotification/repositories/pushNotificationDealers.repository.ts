import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { PushNotificationDealer, PushNotificationDealerDocument } from "../schema/pushNotificationDealers.schema";

@Injectable()
export class PushNotificationDealerRepository {
    constructor(
        @InjectModel(PushNotificationDealer.name)
        private pushNotificationDealerModel: Model<PushNotificationDealerDocument>,
    ) {}

    async find<ConditionObj>(condition: ConditionObj, skipValue?: number, limit?: number) {
        try {
            const dealerList: any = this.pushNotificationDealerModel.find(condition);
            if (skipValue) {
                dealerList.skip(skipValue);
            }
            if (limit) {
                dealerList.limit(limit);
            }
            return dealerList;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PND001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, updateObj: UpdateObj) {
        try {
            const updatedData = await this.pushNotificationDealerModel.updateMany(condition, updateObj);
            return updatedData;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PND002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
