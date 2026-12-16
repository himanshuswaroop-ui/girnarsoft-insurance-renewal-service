import moment = require("moment-timezone");
import { Injectable } from "@nestjs/common";
import { IDateRange } from "../interfaces/healthLead.interface";
import { ISlackNotifyRequest } from "src/core/common/interfaces/ISlackNotify";
import { HealthLeadRepository } from "../repositories/healthLead.repository";
import { HealthFailedLeadRepository } from "../repositories/healthFailedLeads.repository";
import SlackNotify from "src/core/common/services/slackNotify.service";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";

@Injectable()
export class HealthLeadAlertService {
    constructor(
        private healthLeadRepository: HealthLeadRepository,
        private healthLeadFailedRepository: HealthFailedLeadRepository,
        private slackservice: SlackNotify,
    ) {}

    async healthLeadPushAlerts(req: IDateRange) {
        try {
            const currDate = moment().utc();
            let startDate = currDate.clone().subtract({ hours: 23, minutes: 59, seconds: 59 }).toISOString();
            let endDate = currDate.toISOString();
            if (req.start_date && req.end_date) {
                startDate = req.start_date;
                endDate = req.end_date;
            }

            const startDateFormatted = String(startDate).split("T")[0];
            const endDateFormatted = String(endDate).split("T")[0];
            const findCondition = { createdAt: { $gte: startDate, $lte: endDate } };
            const failedCount = await this.healthLeadFailedRepository.countDocuments(findCondition);
            const successCount = await this.healthLeadRepository.countDocuments(findCondition);
            const date = `${startDateFormatted} to ${endDateFormatted}`;

            const slackData: ISlackNotifyRequest = {
                type: Constants.SLACK_NOTIFY_TYPE.HEALTH_LEAD_PUSH,
                failedCount,
                successCount,
                totalCount: failedCount + successCount,
                date,
            };
            await this.slackservice.sendSlackNotification(slackData);
            return Promise.resolve({ status: true, message: "Noticaition sent" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("HLA001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
