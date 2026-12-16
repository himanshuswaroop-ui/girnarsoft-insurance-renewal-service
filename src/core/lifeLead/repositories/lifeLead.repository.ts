import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { LifeLead, LifeLeadDocument } from "../schema/lifeLead.schema";

@Injectable()
export class LifeLeadRepository {
    constructor(
        @InjectModel(LifeLead.name)
        private lifeLeadModel: Model<LifeLeadDocument>,
    ) {}

    async findOne(condition: Record<string, any>) {
        try {
            const document = await this.lifeLeadModel.findOne(condition).sort({ _id: -1 }).exec();
            return Promise.resolve(document);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async find(condition: Record<string, any>, projection: Record<string, any> = {}, options?: Record<string, any>) {
        try {
            const documents: any = this.lifeLeadModel.find(condition, projection);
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

    async create(data: Partial<LifeLead> | Record<string, any>) {
        try {
            const created = await this.lifeLeadModel.create(data);
            return Promise.resolve(created);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async update(condition: Record<string, any>, update: Record<string, any>) {
        try {
            return await this.lifeLeadModel.updateOne(condition, update).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async updateMany(condition: Record<string, any>, update: Record<string, any>) {
        try {
            return await this.lifeLeadModel.updateMany(condition, update).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
