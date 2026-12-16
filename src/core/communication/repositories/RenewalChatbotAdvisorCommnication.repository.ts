import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import {
    RenewalChatbotAdvisorCommnicationLead,
    RenewalChatbotAdvisorCommnicationLeadDocument,
} from "../schema/renewalChatbotAdvisorCommunication.schema";

@Injectable()
export class RenewalChatbotAdvisorCommnicationRepository {
    constructor(
        @InjectModel(RenewalChatbotAdvisorCommnicationLead.name)
        private renewalChatbotAdvisorCommnicationLeadModel: Model<RenewalChatbotAdvisorCommnicationLeadDocument>,
    ) {}

    async findOneDoc<ConditionObj, ProjectionObj = Record<string, unknown>>(
        condition: ConditionObj,
        projection: ProjectionObj = {} as ProjectionObj,
        options?: any,
    ) {
        try {
            const commData = this.renewalChatbotAdvisorCommnicationLeadModel.findOne(condition, projection);
            return Promise.resolve(commData);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RCACR001",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async createDoc(commLead: RenewalChatbotAdvisorCommnicationLead) {
        try {
            const createdLead = await this.renewalChatbotAdvisorCommnicationLeadModel.create(commLead);
            return Promise.resolve(createdLead);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RCACR002",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    async findByIdAndUpdate<UpdateObj>(id: string, updates: UpdateObj) {
        try {
            const commData = await this.renewalChatbotAdvisorCommnicationLeadModel.findByIdAndUpdate(id, updates, {
                new: true,
            });
            if (!commData) {
                return Promise.reject("Data not found");
            }
            return Promise.resolve(commData);
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "RCACR003",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }
}
