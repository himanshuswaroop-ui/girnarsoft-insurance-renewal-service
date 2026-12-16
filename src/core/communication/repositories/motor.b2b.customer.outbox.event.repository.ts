import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
    MotorB2BCustomerOutboxEvent,
    MotorB2BCustomerOutboxEventDocument,
} from "../schema/motor.b2b.customer.outbox.event.schema";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class MotorB2BCustomerOutboxEventRepository {
    constructor(
        @InjectModel(MotorB2BCustomerOutboxEvent.name)
        private outboxEventModel: Model<MotorB2BCustomerOutboxEventDocument>,
    ) {}

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const outboxEvent = await this.outboxEventModel.findOne(condition).exec();
            return Promise.resolve(outboxEvent);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOER001",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async find<ConditionObj>(
        condition: ConditionObj,
        projection?: any,
        sortOptions?: any,
        skipValue?: number,
        limit?: number,
    ) {
        try {
            let query: any = this.outboxEventModel.find(condition, projection);

            if (sortOptions) {
                query = query.sort(sortOptions);
            }
            if (skipValue) {
                query = query.skip(skipValue);
            }
            if (limit) {
                query = query.limit(limit);
            }

            const outboxEvents = await query.exec();
            return Promise.resolve(outboxEvents);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOER002",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(err),
                ),
            );
        }
    }

    async create(data: Partial<MotorB2BCustomerOutboxEvent>) {
        try {
            const createdOutboxEvent = await this.outboxEventModel.create(data);
            return Promise.resolve(createdOutboxEvent);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOER003",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async insertMany(docs: Partial<MotorB2BCustomerOutboxEvent>[], options?: { ordered?: boolean }) {
        try {
            const result = await this.outboxEventModel.insertMany(docs, options);
            return Promise.resolve(result);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOER004",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async updateById<UpdateObj>(id: string, value: UpdateObj, unsetValue: any = {}) {
        try {
            const updatedOutboxEvent = await this.outboxEventModel
                .findByIdAndUpdate(id, { $set: value, $unset: unsetValue }, { new: true })
                .exec();
            return Promise.resolve(updatedOutboxEvent);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOER005",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, value: UpdateObj, unsetValue: any = {}) {
        try {
            const updatedOutboxEvent = await this.outboxEventModel
                .findOneAndUpdate(condition, { $set: value, $unset: unsetValue }, { new: true })
                .exec();
            return Promise.resolve(updatedOutboxEvent);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOER006",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async countDocuments(filters: any) {
        try {
            const count = await this.outboxEventModel.countDocuments(filters);
            return Promise.resolve(count);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MB2BOER007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, updateData: UpdateObj) {
        try {
            const result = await this.outboxEventModel.updateMany(condition, { $set: updateData });
            return Promise.resolve(result);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOER008",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }
}
