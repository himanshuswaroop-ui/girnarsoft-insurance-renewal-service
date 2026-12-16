import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IDialerData } from "../interfaces/dialer.interface";
import { DialerDealer, DialerDealerDocumet } from "../schema/dialerDealer.schema";
@Injectable()
export class DialerDealerRepository {
    constructor(
        @InjectModel(DialerDealer.name)
        private dialerDealerModel: Model<DialerDealerDocumet>,
    ) {}

    async create(dialerData: IDialerData) {
        try {
            const createdLead = await this.dialerDealerModel.create(dialerData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DDR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const dialerLead = await this.dialerDealerModel.findByIdAndUpdate(id, updates, { new: true });
            if (!dialerLead) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("DDR002", MessageConstants.DIALER_LEAD_NOT_FOUND),
                );
            }
            return Promise.resolve(dialerLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DDR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const dialerData: any = this.dialerDealerModel.find(condition, projection);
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
            throw ResponseFormatter.getFormattedError("DDR004", MessageConstants.DIALER_LEAD_NOT_FOUND);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async findOne<ConditionObj>(condition: ConditionObj, options?: any) {
        try {
            const lead = this.dialerDealerModel.findOne(condition);
            if (options?.sortOptions) {
                lead.sort(options.sortOptions);
            }
            if (options?.projection) {
                lead.projection(options.projection);
            }
            return Promise.resolve(lead.exec());
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DDR005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(findCondition: ConditionObj, updates: UpdateObj) {
        try {
            const result = await this.dialerDealerModel.updateMany(findCondition, updates);
            return Promise.resolve({ message: "Dialer data updated successfully" });
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DDR006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async countDocuments<ConditionObj>(condition: ConditionObj): Promise<number> {
        try {
            const count = await this.dialerDealerModel.countDocuments(condition);
            return Promise.resolve(count);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DDR007", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
