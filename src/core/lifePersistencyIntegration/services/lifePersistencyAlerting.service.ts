import { Injectable } from "@nestjs/common";
import { MessageConstants } from "src/config/constants/message.constants";
import { ServiceError } from "src/decorators/service-error.decorator";
import { LifePersistencyReportService } from "./lifePersistencyReport.service";
import moment from "moment-timezone";
import { Constants } from "src/config/constants/constants";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import {
    IErrorData,
    IErrorDataByPeriod,
    IInsurerErrorMetrics,
} from "../interfaces/lifePersistencyIntegration.interface";

@Injectable()
export class LifePersistencyAlertingService {
    constructor(
        private readonly lifePersistencyReportService: LifePersistencyReportService,
        private readonly communicationAPIService: CommunicationAPIService,
    ) {}

    @ServiceError("LPIAS001", MessageConstants.LIFE_PERSISTENCY_ALERTING_SEND_MAIL_FAILED)
    public async sendMail() {
        const { errorData, insurers, todayDateRange, lastWeekDateRange } = await this.getErrorData();
        await this.sendCommunication(errorData, insurers, todayDateRange, lastWeekDateRange);
        return Promise.resolve({ status: 200, message: "Email sent successfully." });
    }

    @ServiceError("LPIAS002", MessageConstants.LIFE_PERSISTENCY_ALERTING_GET_ERROR_DATA_FAILED)
    public async getErrorData(): Promise<{
        errorData: IErrorData;
        insurers: { insurer_id: number; insurer_name?: string }[];
        todayDateRange: string;
        lastWeekDateRange: string;
    }> {
        const { insurers } = await this.lifePersistencyReportService.getSummaryData(
            moment().subtract(30, "days").startOf("day").toDate(),
            moment().subtract(1, "day").endOf("day").toDate(),
        );

        const today = moment().subtract(1, "day").startOf("day").toDate();
        const todayEnd = moment().subtract(1, "day").endOf("day").toDate();
        const lastWeekErrorStart = moment().subtract(7, "days").startOf("day").toDate();
        const lastWeekErrorEnd = moment().subtract(1, "day").endOf("day").toDate();
        const lastWeekNpCdStart = moment().subtract(7, "days").startOf("day").toDate();
        const lastWeekNpCdEnd = moment().subtract(5, "days").endOf("day").toDate();

        const [todayData, lastWeekErrorData, lastWeekNpCdData] = await Promise.all([
            this.buildPeriodData(insurers, today, todayEnd),
            this.buildPeriodData(insurers, lastWeekErrorStart, lastWeekErrorEnd),
            this.buildPeriodData(insurers, lastWeekNpCdStart, lastWeekNpCdEnd),
        ]);
        const lastWeekData: Record<string, IInsurerErrorMetrics> = {};
        for (const insurer of insurers) {
            const id = String(insurer.insurer_id);
            lastWeekData[id] = {
                notProcessedPercentage: lastWeekNpCdData[id]?.notProcessedPercentage ?? 0,
                apiHitErrorPercentage: lastWeekErrorData[id]?.apiHitErrorPercentage ?? 0,
                cycleDeviationPercentage: lastWeekNpCdData[id]?.cycleDeviationPercentage ?? 0,
            };
        }

        const todayDateRange = `${moment(today).format("DD/MM/YYYY")} - ${moment(todayEnd).format("DD/MM/YYYY")}`;
        const lastWeekDateRange = `${moment(lastWeekErrorStart).format("DD/MM/YYYY")} - ${moment(
            lastWeekErrorEnd,
        ).format("DD/MM/YYYY")}`;

        return {
            errorData: {
                today: todayData,
                lastWeek: lastWeekData,
            },
            insurers,
            todayDateRange,
            lastWeekDateRange,
        };
    }

    private async buildPeriodData(
        insurers: { insurer_id: number; insurer_name?: string }[],
        fromDate: Date,
        toDate: Date,
    ): Promise<IErrorDataByPeriod> {
        const result: IErrorDataByPeriod = {};
        await Promise.all(
            insurers.map(async (insurer) => {
                const data = await this.lifePersistencyReportService.getInsurerData(
                    fromDate,
                    toDate,
                    insurer.insurer_id,
                );
                result[String(insurer.insurer_id)] = {
                    notProcessedPercentage: data.notProcessedPercent ?? 0,
                    apiHitErrorPercentage: data.failedApiHitsPercent ?? 0,
                    cycleDeviationPercentage: data.deviationPercent ?? 0,
                };
            }),
        );
        return result;
    }

    @ServiceError("LPIAS003", MessageConstants.COMMUNICATION_SERVICE_ERROR)
    private async sendCommunication(
        errorData: IErrorData,
        insurers: { insurer_id: number; insurer_name?: string }[],
        todayDateRange: string,
        lastWeekDateRange: string,
    ) {
        const errorTableHtml = this.generateErrorDataTableHtml(errorData, insurers, todayDateRange, lastWeekDateRange);
        if (!errorTableHtml || !errorTableHtml.trim()) {
            return;
        }
        const templateVariables = {
            failed_table: errorTableHtml,
        };
        const subjectVariable = {
            send_date: moment().format("DD/MM/YYYY"),
        };

        const emailCommData = {
            template_name: Constants.LIFE_PERSISTENCY_INTEGRATION_ERROR_ALERT_TEMPLATE_NAME,
            template_variable: JSON.stringify(templateVariables),
            subject_variable: JSON.stringify(subjectVariable),
            to: "",
            reference_type: "life_insurance_integration_error_alert",
            reference_id: "life_insurance_integration_error_alert",
        };

        const response = await this.communicationAPIService.sendEmailCommunication(
            Constants.MODULE_NAMES.RENEWAL_NOTICE_ALERT,
            { data: emailCommData },
            "",
        );
        return true;
    }

    private generateErrorDataTableHtml(
        errorData: IErrorData,
        insurers: { insurer_id: number; insurer_name?: string }[],
        todayDateRange: string,
        lastWeekDateRange: string,
    ): string {
        const insurerMap = Object.fromEntries(insurers.map((i) => [String(i.insurer_id), i.insurer_name ?? "N/A"]));

        /** Daily: only include if any insurer >= error threshold; only API Error % column */
        const buildErrorOnlyTable = (
            periodData: IErrorDataByPeriod | Record<string, IInsurerErrorMetrics>,
            periodLabel: string,
            dateRange: string,
        ): string => {
            const entries = Object.entries(periodData);
            if (entries.length === 0) return "";

            const showApiError = entries.some(
                ([_, m]) => (m.apiHitErrorPercentage ?? 0) >= Constants.LIFE_PERSISTENCY_SUMMARY_ERROR_THRESHOLD,
            );
            if (!showApiError) return "";

            let tableHtml = `<h4>${this.escapeHtml(periodLabel)} (${this.escapeHtml(dateRange)})</h4>`;
            tableHtml += '<table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse;">';
            tableHtml +=
                '<thead><tr style="background-color: #f2f2f2;"><th>Insurer</th><th>API Error %</th></tr></thead><tbody>';

            for (const [insurerId, metrics] of entries) {
                const insurerName = insurerMap[insurerId] ?? "N/A";
                const displayName = `${insurerName} (${insurerId})`;
                tableHtml += `<tr><td>${this.escapeHtml(displayName)}</td><td>${
                    metrics.apiHitErrorPercentage ?? 0
                }</td></tr>`;
            }
            tableHtml += "</tbody></table>";
            return tableHtml;
        };

        /** Weekly: only include if any column meets threshold; show column only if any insurer >= threshold */
        const buildFullTable = (
            periodData: IErrorDataByPeriod | Record<string, IInsurerErrorMetrics>,
            periodLabel: string,
            dateRange: string,
        ): string => {
            const entries = Object.entries(periodData);

            if (entries.length === 0) return "";

            const showNotProcessed = entries.some(
                ([_, m]) =>
                    (m.notProcessedPercentage ?? 0) >= Constants.LIFE_PERSISTENCY_SUMMARY_NOT_PROCESSED_THRESHOLD,
            );
            const showApiError = entries.some(
                ([_, m]) => (m.apiHitErrorPercentage ?? 0) >= Constants.LIFE_PERSISTENCY_SUMMARY_ERROR_THRESHOLD,
            );
            const showCycleDeviation = entries.some(
                ([_, m]) =>
                    Math.abs(m.cycleDeviationPercentage ?? 0) >=
                    Constants.LIFE_PERSISTENCY_SUMMARY_CYCLE_DEVIATION_THRESHOLD_PERCENT,
            );
            if (!showNotProcessed && !showApiError && !showCycleDeviation) return "";

            let tableHtml = `<h4>${this.escapeHtml(periodLabel)} (${this.escapeHtml(dateRange)})</h4>`;
            tableHtml += '<table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse;">';
            tableHtml += '<thead><tr style="background-color: #f2f2f2;"><th>Insurer</th>';
            if (showNotProcessed) tableHtml += "<th>Not Processed %</th>";
            if (showApiError) tableHtml += "<th>API Error %</th>";
            if (showCycleDeviation) tableHtml += "<th>Cycle Deviation %</th>";
            tableHtml += "</tr></thead><tbody>";

            for (const [insurerId, metrics] of entries) {
                const insurerName = insurerMap[insurerId] ?? "N/A";
                const displayName = `${insurerName} (${insurerId})`;
                tableHtml += `<tr><td>${this.escapeHtml(displayName)}</td>`;
                if (showNotProcessed) tableHtml += `<td>${metrics.notProcessedPercentage ?? 0}</td>`;
                if (showApiError) tableHtml += `<td>${metrics.apiHitErrorPercentage ?? 0}</td>`;
                if (showCycleDeviation) tableHtml += `<td>${metrics.cycleDeviationPercentage ?? 0}</td>`;
                tableHtml += "</tr>";
            }
            tableHtml += "</tbody></table>";
            return tableHtml;
        };

        const todayTable = buildErrorOnlyTable(errorData.today, "Today", todayDateRange);
        const lastWeekTable = buildFullTable(errorData.lastWeek, "Last Week", lastWeekDateRange);
        return [todayTable, lastWeekTable].filter(Boolean).join("<br/>");
    }

    private escapeHtml(text: string): string {
        return String(text)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }
}
