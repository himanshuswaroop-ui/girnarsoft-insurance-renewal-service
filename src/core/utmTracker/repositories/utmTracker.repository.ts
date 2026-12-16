import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { UtmTracker, UtmTrackerDocument } from "../schema/utmTracker.schema";

@Injectable()
export class UtmTrackerRepository {
    constructor(@InjectModel(UtmTracker.name) private utmTrackerModel: Model<UtmTrackerDocument>) {}

    async create(utmTrackerObj: Partial<UtmTracker>) {
        try {
            const createdObj = await this.utmTrackerModel.create(utmTrackerObj);
            return Promise.resolve(createdObj);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTR001",
                    MessageConstants.UTM_ERRORS.UTM_CREATE_QUERY_FAIL,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async findDocById(id: string) {
        try {
            return this.utmTrackerModel.findById(id);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTR001",
                    MessageConstants.UTM_ERRORS.UTM_DOC_NOT_FOUND,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async findDocByIdAndUpdate<UpdateObj>(id: string, updateObj: UpdateObj) {
        try {
            return this.utmTrackerModel.findByIdAndUpdate(id, updateObj);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "UTR001",
                    MessageConstants.UTM_ERRORS.UTM_DOC_NOT_FOUND,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const b2cLostRenewalData: any = this.utmTrackerModel.find(condition, projection);
            if (options?.sortOptions) {
                b2cLostRenewalData.sort(options.sortOptions);
            }
            if (options?.skipValue) {
                b2cLostRenewalData.skip(options.skipValue);
            }
            if (options?.limit) {
                b2cLostRenewalData.limit(options.limit);
            }
            return b2cLostRenewalData;
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
