import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { PartnerEmail, PartnerEmailDocument } from "../schema/partner.email.schema";
import { Constants } from "src/config/constants/constants";

@Injectable()
export class PartnerEmailRepository {
    constructor(@InjectModel(PartnerEmail.name) private partnerEmailModel: Model<PartnerEmailDocument>) {}

    async insertMany(docs: any) {
        try {
            const createdDocs = await this.partnerEmailModel.insertMany(docs);
            return Promise.resolve(createdDocs);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PER001", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async findDocuments(
        query: any,
        { limit = Constants.PARTNER_COMMUNICATION_CONFIG.RECORDS_LIMIT }: { limit: number },
    ) {
        try {
            const records = await this.partnerEmailModel.find(query).limit(limit).exec();
            return Promise.resolve(records);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PER002", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async findByIdAndUpdate<UpdateObj>(id: any, update: UpdateObj) {
        try {
            const updatedDoc = await this.partnerEmailModel.findByIdAndUpdate(id, update, { new: true });
            return Promise.resolve(updatedDoc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PER003", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateOne<ConditionObj, UpdateObj>(condition: ConditionObj, update: UpdateObj) {
        try {
            const updatedDoc = await this.partnerEmailModel.updateOne(condition, update);
            return Promise.resolve(updatedDoc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PER005", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async updateMany<ConditionObj, UpdateObj>(condition: ConditionObj, update: UpdateObj) {
        try {
            const updatedRes = await this.partnerEmailModel.updateMany(condition, update).exec();
            return Promise.resolve(updatedRes);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PER004", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async findOneDocument<ConditionObj>(condition: ConditionObj) {
        try {
            const partnerCommDoc = await this.partnerEmailModel.findOne(condition);
            return Promise.resolve(partnerCommDoc);
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("PER006", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }

    async insertOneDoc(doc: Partial<PartnerEmailDocument>) {
        try {
            const createdDocs = await this.partnerEmailModel.create(doc);
            return Promise.resolve(createdDocs);
        } catch (err) {
            console.error(" PartnerEmailRepository ~ insertOneDoc ~ err:", err);
            return Promise.reject(
                ResponseFormatter.getFormattedError("PER007", MessageConstants.DB_QUERY_FAILED, JSON.stringify(err)),
            );
        }
    }
}
