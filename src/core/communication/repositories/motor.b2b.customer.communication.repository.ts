import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
    MotorB2BCustomerCommunication,
    MotorB2BCustomerCommunicationDocument,
} from "../schema/motor.b2b.customer.communication.schema";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export class MotorB2BCustomerCommunicationRepository {
    constructor(
        @InjectModel(MotorB2BCustomerCommunication.name)
        private communicationModel: Model<MotorB2BCustomerCommunicationDocument>,
    ) {}

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const communication = await this.communicationModel.findOne(condition).exec();
            return Promise.resolve(communication);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BCR001",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async create(data: Partial<MotorB2BCustomerCommunication>) {
        try {
            const createdCommunication = await this.communicationModel.create(data);
            return Promise.resolve(createdCommunication);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BCR002",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async updateById<UpdateObj>(id: string, value: UpdateObj) {
        try {
            const updatedCommunication = await this.communicationModel
                .findByIdAndUpdate(id, { $set: value }, { new: true })
                .exec();
            return Promise.resolve(updatedCommunication);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BCR003",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }
}
