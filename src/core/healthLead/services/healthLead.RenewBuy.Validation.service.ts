import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Constants } from "src/config/constants/constants";
import { HealthLeadRepository } from "../repositories/healthLead.repository";
import { RenewBuyHealthLeadAuditRepository } from "../repositories/renewBuyHealthLeadAudit.repository";
import { IHealthLeadDoc } from "../interfaces/healthLead.interface";
import {
    RENEWBUY_HEALTH_LEAD_AUDIT_FIELDS,
    RenewBuyHealthAuditFieldConfig,
} from "../constants/renewBuyHealthLeadAudit.constants";

@Injectable()
export class HealthLeadRenewBuyValidationService {
    constructor(
        private readonly healthLeadRepository: HealthLeadRepository,
        private readonly renewBuyHealthLeadAuditRepository: RenewBuyHealthLeadAuditRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private syncRenewBuyFlag(originalLead: IHealthLeadDoc, savedLead?: IHealthLeadDoc) {
        try {
            if (this.isRenewBuyHealthLead(originalLead) && savedLead) {
                savedLead.isRbRequest = originalLead.isRbRequest;
            }
        } catch (error) {
            this.logger.error("Health syncRenewBuyFlag ~ error:", error);
        }
    }

    isRenewBuyHealthLead(lead: any): boolean {
        return Number(lead?.isRbRequest) === 1;
    }

    async captureRenewBuyLeadAudit(
        originalLead: IHealthLeadDoc,
        processedLead?: IHealthLeadDoc,
        fallbackStatus?: string,
        error?: any,
    ) {
        try {
            const originalLeadForAudit = this.getLeadPayloadForAudit(originalLead);
            if (!this.isRenewBuyHealthLead(originalLeadForAudit)) {
                return false;
            }

            const leadForMetadata = processedLead || originalLeadForAudit;
            this.syncRenewBuyFlag(originalLeadForAudit, leadForMetadata);
            const latestLead = await this.getLatestHealthLeadForAudit(leadForMetadata);
            const leadForAudit = latestLead || leadForMetadata || originalLeadForAudit;
            this.syncRenewBuyFlag(originalLeadForAudit, leadForAudit);
            const missingFields = this.getRenewBuyMissingFields(originalLeadForAudit);

            await this.renewBuyHealthLeadAuditRepository.upsert(this.getRenewBuyAuditCondition(leadForAudit), {
                audit_key: this.getRenewBuyAuditKey(leadForAudit),
                itms_ticket_id: this.getAuditTicketId(leadForAudit || leadForMetadata || originalLeadForAudit),
                visit_id: leadForAudit?.visit_id || originalLeadForAudit?.visit_id || leadForMetadata?.visit_id || "",
                isRbRequest: Number(originalLeadForAudit?.isRbRequest),
                health_lead_id: leadForAudit?._id ? String(leadForAudit._id) : "",
                missing_fields: missingFields,
                missing_field_count: missingFields.length,
                final_status: fallbackStatus || leadForAudit?.status || Constants.LEAD_PUSH_STATUS.IN_PROGRESS,
                stage: leadForAudit?.stage,
                retry: leadForAudit?.retry,
                errorMsg: leadForAudit?.errorMsg || error?.message || "",
                error_code: leadForAudit?.error_code || error?.code || "",
                lmw_mongo_id: leadForAudit?.lmw_mongo_id || "",
                lms_lead_id: leadForAudit?.lms_lead_id || 0,
                renewal_lms_id: leadForAudit?.renewal_lms_id || 0,
            });

            return true;
        } catch (auditError) {
            this.logger.error("HealthLeadRenewBuyValidationService ~ captureRenewBuyLeadAudit ~ error:", auditError);
            return false;
        }
    }

    private async getLatestHealthLeadForAudit(lead: IHealthLeadDoc): Promise<any | null> {
        try {
            if (lead?._id) {
                return await this.healthLeadRepository.findOne({ _id: lead._id });
            }
            if (lead?.itms_ticket_id) {
                return await this.healthLeadRepository.findOne({ itms_ticket_id: lead.itms_ticket_id });
            }
            return null;
        } catch (error) {
            this.logger.error("HealthLeadRenewBuyValidationService ~ getLatestHealthLeadForAudit ~ error:", error);
            return null;
        }
    }

    private getRenewBuyMissingFields(lead: any) {
        return RENEWBUY_HEALTH_LEAD_AUDIT_FIELDS.reduce((missingFields: any[], fieldConfig) => {
            const missingReason = this.getRenewBuyMissingReason(lead, fieldConfig);
            if (!missingReason) {
                return missingFields;
            }

            missingFields.push({
                fieldPath: fieldConfig.fieldPath,
                reason: missingReason,
                sourceType: fieldConfig.sourceType,
                sources: fieldConfig.sources || [],
                description: fieldConfig.description || "",
                receivedValue: this.getNestedValue(lead, fieldConfig.fieldPath) ?? null,
            });

            return missingFields;
        }, []);
    }

    private getRenewBuyMissingReason(lead: any, fieldConfig: RenewBuyHealthAuditFieldConfig): string {
        const nestedValue = this.getNestedValueWithExistence(lead, fieldConfig.fieldPath);
        if (!nestedValue.exists) {
            return "KEY_NOT_PRESENT";
        }

        const value = nestedValue.value;
        if (value === null || value === undefined) {
            return "NULL_OR_UNDEFINED";
        }

        if (typeof value === "string" && this.isMissingStringValue(value)) {
            if (this.canReceiveEmptyString(fieldConfig) && value.trim() === "") {
                return "";
            }
            return "EMPTY_VALUE";
        }

        if (fieldConfig.treatEmptyArrayAsMissing && Array.isArray(value) && value.length === 0) {
            return "EMPTY_ARRAY";
        }

        if (
            fieldConfig.treatEmptyObjectAsMissing &&
            this.isPlainObject(value) &&
            Object.keys(value).length === 0
        ) {
            return "EMPTY_OBJECT";
        }

        return "";
    }

    private getLeadPayloadForAudit(lead: any): any {
        if (lead?.data && this.isPlainObject(lead.data)) {
            return lead.data;
        }
        return lead;
    }

    private getNestedValue(lead: any, path: string) {
        return this.getNestedValueWithExistence(lead, path).value;
    }

    private getNestedValueWithExistence(lead: any, path: string): { exists: boolean; value: any } {
        const keys = path.split(".");
        let current = lead;

        for (const key of keys) {
            if (current === null || current === undefined || !Object.prototype.hasOwnProperty.call(current, key)) {
                return { exists: false, value: undefined };
            }
            current = current[key];
        }

        return { exists: true, value: current };
    }

    private isMissingStringValue(value: string): boolean {
        const formattedValue = value.trim().toLowerCase();
        return ["", "null", "undefined", "null null", "undefined undefined"].includes(formattedValue);
    }

    private canReceiveEmptyString(fieldConfig: RenewBuyHealthAuditFieldConfig): boolean {
        return (
            fieldConfig.allowEmptyValue === true ||
            (fieldConfig.sourceType === "constant" && fieldConfig.description === "PMS sends blank.")
        );
    }

    private isPlainObject(value: any): boolean {
        return value !== null && typeof value === "object" && !Array.isArray(value);
    }

    private getRenewBuyAuditCondition(lead: IHealthLeadDoc) {
        return { audit_key: this.getRenewBuyAuditKey(lead) };
    }

    private getRenewBuyAuditKey(lead: IHealthLeadDoc): string {
        const ticketId = this.getAuditTicketId(lead) || "NA";
        const visitId = lead?.visit_id || "NA";
        return `${ticketId}_${visitId}`;
    }

    private getAuditTicketId(lead: IHealthLeadDoc): number {
        return Number(lead?.itms_ticket_id || 0);
    }
}
