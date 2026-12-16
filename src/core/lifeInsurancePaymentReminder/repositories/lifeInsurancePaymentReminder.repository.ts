import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
    LifeInsurancePaymentReminder,
    LifeInsurancePaymentReminderDocument,
} from "../schema/lifeInsurancePaymentReminder.schema";
import { ReminderStatus } from "../interfaces/lifeInsurancePaymentReminder.interface";

@Injectable()
export class LifeInsurancePaymentReminderRepository {
    constructor(
        @InjectModel(LifeInsurancePaymentReminder.name)
        private reminderModel: Model<LifeInsurancePaymentReminderDocument>,
    ) {}

    async findOne(condition: any) {
        try {
            return await this.reminderModel.findOne(condition).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async find(condition: any, options?: any) {
        try {
            let query = this.reminderModel.find(condition);
            if (options?.sort) {
                query = query.sort(options.sort);
            }
            if (options?.limit) {
                query = query.limit(options.limit);
            }
            if (options?.skip) {
                query = query.skip(options.skip);
            }
            return await query.exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    /** Returns ticket_ids that already have an ACTIVE reminder (for bulk eligibility check). */
    async findActiveTicketIds(ticketIds: number[]): Promise<number[]> {
        try {
            if (ticketIds.length === 0) return [];
            const docs = await this.reminderModel
                .find({ ticket_id: { $in: ticketIds }, status: ReminderStatus.ACTIVE })
                .select("ticket_id")
                .lean()
                .exec();
            return docs.map((d: any) => d.ticket_id);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async create(data: Partial<LifeInsurancePaymentReminder>) {
        try {
            const created = await this.reminderModel.create(data);
            return Promise.resolve(created);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async insertMany(docs: Partial<LifeInsurancePaymentReminder>[]) {
        try {
            if (docs.length === 0) return [];
            const created = await this.reminderModel.insertMany(docs);
            return Promise.resolve(created);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async updateOne(filter: any, update: any) {
        try {
            return await this.reminderModel.updateOne(filter, update).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async updateMany(filter: any, update: any) {
        try {
            return await this.reminderModel.updateMany(filter, update).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async findByIdAndUpdate(id: string, update: any) {
        try {
            return await this.reminderModel.findByIdAndUpdate(id, update, { new: true }).exec();
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async bulkWrite(operations: any[]) {
        try {
            return await this.reminderModel.bulkWrite(operations);
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
