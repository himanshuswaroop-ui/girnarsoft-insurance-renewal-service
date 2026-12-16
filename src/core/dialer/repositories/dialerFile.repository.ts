import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { IDialerData } from "../interfaces/dialer.interface";
import { DialerFile, DialerFileDocumet } from "../schema/dialerFile.schema";
@Injectable()
export class DialerFileRepository {
    constructor(
        @InjectModel(DialerFile.name)
        private dialerFileModel: Model<DialerFileDocumet>,
    ) {}

    async create(DialerData: IDialerData) {
        try {
            const createdLead = await this.dialerFileModel.create(DialerData);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DFR001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async update<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const dialerLead = await this.dialerFileModel.findByIdAndUpdate(id, updates, { new: true });
            if (!dialerLead) {
                return Promise.reject(
                    ResponseFormatter.getFormattedError("DFR002", MessageConstants.DIALER_LEAD_NOT_FOUND),
                );
            }
            return Promise.resolve(dialerLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DFR003", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }

    async find<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const dialerData: any = this.dialerFileModel.find(condition, projection);
            if (options.sortOptions) {
                dialerData.sort(options.sortOptions);
            }
            if (options.skipValue) {
                dialerData.skip(options.skipValue);
            }
            if (options.limit) {
                dialerData.limit(options.limit);
            }
            if (dialerData) {
                return dialerData;
            }
            throw ResponseFormatter.getFormattedError("DFR004", MessageConstants.DIALER_LEAD_NOT_FOUND);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async findOne<ConditionObj>(condition: ConditionObj) {
        try {
            const lead = this.dialerFileModel.findOne(condition).exec();
            return Promise.resolve(lead);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DFR006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(findCondition: ConditionObj, updates: UpdateObj) {
        try {
            const result = await this.dialerFileModel.updateMany(findCondition, updates);
            return Promise.resolve({ message: "Dialer File data updated successfully" });
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("DFR006", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}
