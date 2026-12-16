import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IDialerData } from "../interfaces/dialer.interface";
import { DialerCustomer, DialerCustomerDocumet } from "../schema/dialerCustomer.schema";
@Injectable()
export class DialerCustomerRepository {
    constructor(
        @InjectModel(DialerCustomer.name)
        private dialerCustomerModel: Model<DialerCustomerDocumet>,
    ) {}

    async create(dialerData: IDialerData[]) {
        try {
            const createdLead = await this.dialerCustomerModel.create(dialerData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DCR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const dialerLead = await this.dialerCustomerModel.findByIdAndUpdate(id, updates, { new: true });
            if (!dialerLead) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("DCR002", MessageConstants.DIALER_LEAD_NOT_FOUND),
                );
            }
            return Promise.resolve(dialerLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DCR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const dialerData = this.dialerCustomerModel.find(condition, projection);
            if (options?.sortOptions) {
                dialerData.sort(options.sortOptions);
            }
            if (options?.skipValue) {
                dialerData.skip(options.skipValue);
            }
            if (options?.limit) {
                dialerData.limit(options.limit);
            }
            if (dialerData) {
                return dialerData;
            }
            throw ResponseFormatter.getFormattedError("DCR004", MessageConstants.DIALER_LEAD_NOT_FOUND);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const lead = this.dialerCustomerModel.findOne(condition);
            return Promise.resolve(lead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DCR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(findCondition: ConditionObj, updates: UpdateObj) {
        try {
            const result = await this.dialerCustomerModel.updateMany(findCondition, updates);
            return Promise.resolve({ message: "Dialer data updated successfully" });
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DCR006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async countDocuments<ConditionObj>(condition: ConditionObj): Promise<number> {
        try {
            const count = await this.dialerCustomerModel.countDocuments(condition);
            return Promise.resolve(count);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DCR007", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
