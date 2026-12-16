import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { LifeVoiceBot, LifeVoiceBotDocument } from "../schema/lifeVoiceBot.schema";

@Injectable()
export class LifeVoiceBotRepository {
    constructor(
        @InjectModel(LifeVoiceBot.name)
        private lifeVoiceBotModel: Model<LifeVoiceBotDocument>,
    ) {}

    async findOne(condition: Record<string, any>) {
        try {
            const document = await this.lifeVoiceBotModel.findOne(condition).sort({ _id: -1 }).exec();
            return Promise.resolve(document);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async findById(id: string) {
        try {
            const document = await this.lifeVoiceBotModel.findById(id).exec();
            return Promise.resolve(document);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async find(condition: Record<string, any>, projection: Record<string, any> = {}, options?: Record<string, any>) {
        try {
            const documents: any = this.lifeVoiceBotModel.find(condition, projection);
            if (options?.sortOptions) {
                documents.sort(options.sortOptions);
            }
            if (options?.skipValue) {
                documents.skip(options.skipValue);
            }
            if (options?.limit) {
                documents.limit(options.limit);
            }
            return documents.exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async create(data: Partial<LifeVoiceBot> | Record<string, any>) {
        try {
            const created = await this.lifeVoiceBotModel.create(data);
            return Promise.resolve(created);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async update(condition: Record<string, any>, update: Record<string, any>) {
        try {
            return await this.lifeVoiceBotModel.updateOne(condition, update).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async updateMany(condition: Record<string, any>, update: Record<string, any>) {
        try {
            return await this.lifeVoiceBotModel.updateMany(condition, update).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
