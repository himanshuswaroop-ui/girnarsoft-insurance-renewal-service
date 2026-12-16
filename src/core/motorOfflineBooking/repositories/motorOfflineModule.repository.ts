import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { MotorOfflineBooking, MotorOfflineBookingDocumet } from "../schema/motorOfflineModule.schema";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IMotorOfflineData } from "../interfaces/motorOfflineModule.interface";
@Injectable()
export class MotorOfflineBookingRepository {
    constructor(
        @InjectModel(MotorOfflineBooking.name)
        private motorOfflineBookingModel: Model<MotorOfflineBookingDocumet>,
    ) {}

    async create(motorOfflineData: IMotorOfflineData) {
        try {
            const createdLead = await this.motorOfflineBookingModel.create(motorOfflineData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOLY001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const motorOfflineLead = await this.motorOfflineBookingModel.findByIdAndUpdate(id, updates, { new: true });
            if (!motorOfflineLead) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("MOLY005", MessageConstants.MOTOR_OFFLINE_LEAD_NOT_FOUND),
                );
            }
            return Promise.resolve(motorOfflineLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOLY002", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const motorOfflineData: any = this.motorOfflineBookingModel.find(condition, projection);
            if (options.sortOptions) {
                motorOfflineData.sort(options.sortOptions);
            }
            if (options.skipValue) {
                motorOfflineData.skip(options.skipValue);
            }
            if (options.limit) {
                motorOfflineData.limit(options.limit);
            }
            if (motorOfflineData) {
                return motorOfflineData;
            } else {
                throw ResponseFormatter.getFormattedError("MOLY006", MessageConstants.MOTOR_OFFLINE_LEAD_NOT_FOUND);
            }
        } catch (error) {
            console.log("error", error);
            return Promise.reject(error);
        }
    }

    async findOne(condition: any) {
        try {
            const lead = this.motorOfflineBookingModel.findOne(condition).exec();
            return Promise.resolve(lead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOLY003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateMany(ids: any, updates: any) {
        try {
            const result = await this.motorOfflineBookingModel.updateMany({ _id: { $in: ids } }, updates);
            return Promise.resolve({ message: "Motor Offline data updated successfully" });
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("MOLY004", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
