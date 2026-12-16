import { Injectable } from "@nestjs/common";
import { SMELeadReportDto } from "../dto/smeLeadReport.dto";
import { isValidObjectId } from "mongoose";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { SMELeadRepository } from "../repositories/smeLead.repository";
import { SMEFailedLeadRepository } from "../repositories/smeFailedLead.repository";
import { find, findKey } from "lodash";
import { Constants } from "src/config/constants/constants";

@Injectable()
export class SMELeadReportService {
    constructor(
        private readonly smeLeadRepository: SMELeadRepository,
        private readonly smeFailedLeadRepository: SMEFailedLeadRepository,
    ) {}

    async getAllLeads(query: SMELeadReportDto) {
        try {
            const limit = 20;
            const page_no = query.page_no || 1;
            const sortOptions = { _id: -1 };
            const skipValue = (page_no - 1) * limit;

            const findCondition: {
                [key: string]: string | number;
            } = {};

            if (query.lead_id) {
                if (!isValidObjectId(query.lead_id)) {
                    throw ResponseFormatter.getFormattedError("SMERS001", MessageConstants.OBJECT_ID_INVALID);
                }
                findCondition.visit_id = query.lead_id;
            }
            if (query.id) {
                if (!isValidObjectId(query.id)) {
                    throw ResponseFormatter.getFormattedError("SMERS005", MessageConstants.OBJECT_ID_INVALID);
                }
                findCondition._id = query.id;
            }
            if (query.ticket_id) findCondition.itms_ticket_id = query.ticket_id;
            if (query.status) findCondition.status = query.status;

            let projections: { [index: string]: number } = {};
            if (query.complete_data_required !== 1) {
                projections = {
                    itms_ticket_id: 1,
                    stage: 1,
                    retry: 1,
                    errorMsg: 1,
                    "prevPolicyDetails.policyNumber": 1,
                    end_date: 1,
                    policy_medium: 1,
                    status: 1,
                    sum_insured: 1,
                    "proposerDetails.firstName": 1,
                    "proposerDetails.lastName": 1,
                    "selectedQuotesResponse.planName": 1,
                    "selectedQuotesResponse.insurerName": 1,
                    createdAt: 1,
                    updatedAt: 1,
                };
            }

            const successResponse = await this.smeLeadRepository.find(
                findCondition,
                projections,
                sortOptions,
                skipValue,
                limit,
            );
            const updatedSuccessResponse = successResponse.map((successLead) => {
                const newLead = { ...successLead }._doc;
                newLead.stage = findKey(Constants.SME_LEAD_STAGES, { code: Number(successLead.stage) })
                    ? find(Constants.SME_LEAD_STAGES, { code: Number(successLead.stage) }).name
                    : "Unknown";
                return newLead;
            });
            return updatedSuccessResponse;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SMERS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getAllFailedLeads(query: SMELeadReportDto) {
        try {
            const limit = 20;
            const page_no = query.page_no || 1;
            const sortOptions = { _id: -1 };
            const skipValue = (page_no - 1) * limit;

            const findCondition: {
                [key: string]: string | number;
            } = {
                status: 0,
            };

            if (query.ticket_id) findCondition.itms_ticket_id = query.ticket_id;
            if (query.lead_id) {
                if (!isValidObjectId(query.lead_id)) {
                    throw ResponseFormatter.getFormattedError("SMERS003", MessageConstants.OBJECT_ID_INVALID);
                }
                findCondition.visit_id = query.lead_id;
            }
            if (query.id) {
                if (!isValidObjectId(query.id)) {
                    throw ResponseFormatter.getFormattedError("SMERS006", MessageConstants.OBJECT_ID_INVALID);
                }
                findCondition._id = query.id;
            }

            let projection: { [index: string]: number } = {};
            if (query.complete_data_required !== 1) {
                projection = { itms_ticket_id: 1, stage: 1, retry: 1, error: 1, status: 1 };
            }
            const failedResponse = await this.smeFailedLeadRepository.find(
                findCondition,
                projection,
                sortOptions,
                skipValue,
                limit,
            );

            const updatedFailedResponse = failedResponse.map((failedLead) => {
                const newLead = { ...failedLead }._doc;
                newLead.stage = findKey(Constants.SME_LEAD_STAGES, { code: Number(failedLead.stage) })
                    ? find(Constants.SME_LEAD_STAGES, { code: Number(failedLead.stage) }).name
                    : "Unknown";
                return newLead;
            });
            return updatedFailedResponse;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("SMERS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
