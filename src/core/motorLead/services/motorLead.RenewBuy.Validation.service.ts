import { Inject, Injectable } from "@nestjs/common";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { Constants } from "src/config/constants/constants";
import { IMotorLeadDoc } from "../interfaces/motorLead.interface";
import { MotorLeadRepository } from "../repositories/motorLead.repository";
import { RenewBuyMotorLeadAuditRepository } from "../repositories/renewBuyMotorLeadAudit.repository";
import {
    RENEWBUY_MOTOR_LEAD_AUDIT_FIELDS,
    RenewBuyAuditFieldConfig,
} from "../constants/renewBuyMotorLeadAudit.constants";

@Injectable()
export class MotorLeadRenewBuyValidationService {
    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly renewBuyMotorLeadAuditRepository: RenewBuyMotorLeadAuditRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private syncRenewBuyFlag(originalLead: IMotorLeadDoc, savedLead?: any) {
        try {
            if (this.isRenewBuyLead(originalLead) && savedLead && !Array.isArray(savedLead)) {
                savedLead.isRbRequest = originalLead.isRbRequest;
            }
        } catch (error) {
            this.logger.error("Motor syncRenewBuyFlag ~ error:", error);
        }
    }

    isRenewBuyLead(lead: any): boolean {
        return Number(lead?.isRbRequest) === 1;
    }

    async captureRenewBuyLeadAudit(originalLead: IMotorLeadDoc, processedLead?: any, fallbackStatus?: string, error?: any) {
        try {
            if (!this.isRenewBuyLead(originalLead)) {
                return false;
            }

            const leadForMetadata = processedLead && !Array.isArray(processedLead) ? processedLead : originalLead;
            this.syncRenewBuyFlag(originalLead, leadForMetadata);
            const latestLead = await this.getLatestMotorLeadForAudit(leadForMetadata);
            const leadForAudit = latestLead || leadForMetadata || originalLead;
            this.syncRenewBuyFlag(originalLead, leadForAudit);
            const missingFields = this.getRenewBuyMissingFields(originalLead);
            const auditPolicyType = this.getRenewBuyAuditPolicyType(leadForAudit || leadForMetadata || originalLead);

            await this.renewBuyMotorLeadAuditRepository.upsert(this.getRenewBuyAuditCondition(leadForAudit), {
                audit_key: this.getRenewBuyAuditKey(leadForAudit),
                itms_ticket_id: this.getAuditTicketId(leadForAudit || leadForMetadata || originalLead),
                registration_number:
                    leadForAudit?.registration_number || originalLead?.registration_number || leadForMetadata?.registration_number || "",
                renewal_policy_type: auditPolicyType,
                prev_policy_type: leadForAudit?.prev_policy_type || leadForMetadata?.prev_policy_type || originalLead?.prev_policy_type || "",
                policy_medium: leadForAudit?.policy_medium || leadForMetadata?.policy_medium || originalLead?.policy_medium || "",
                isRbRequest: Number(originalLead?.isRbRequest),
                motor_lead_id: leadForAudit?._id ? String(leadForAudit._id) : "",
                missing_fields: missingFields,
                missing_field_count: missingFields.length,
                final_status: fallbackStatus || leadForAudit?.status || Constants.LEAD_PUSH_STATUS.IN_PROGRESS,
                stage: leadForAudit?.stage,
                retry: leadForAudit?.retry,
                errorMsg: leadForAudit?.errorMsg || error?.message || "",
                error_code: leadForAudit?.error_code || error?.code || "",
                lmw_mongo_id: leadForAudit?.lmw_mongo_id || "",
                lms_lead_id: leadForAudit?.lms_lead_id || 0,
                pos_token: leadForAudit?.pos_token || "",
            });

            return true;
        } catch (auditError) {
            this.logger.error("MotorLeadRenewBuyValidationService ~ captureRenewBuyLeadAudit ~ error:", auditError);
            return false;
        }
    }

    private async getLatestMotorLeadForAudit(lead: IMotorLeadDoc): Promise<any | null> {
        try {
            if (lead?._id) {
                return await this.motorLeadRepository.findOne({ _id: lead._id });
            }
            if (lead?.itms_ticket_id) {
                return await this.motorLeadRepository.findOne({
                    itms_ticket_id: lead.itms_ticket_id,
                    renewal_policy_type: lead.renewal_policy_type,
                });
            }
            return null;
        } catch (error) {
            this.logger.error("MotorLeadRenewBuyValidationService ~ getLatestMotorLeadForAudit ~ error:", error);
            return null;
        }
    }

    private getRenewBuyMissingFields(lead: any) {
        return RENEWBUY_MOTOR_LEAD_AUDIT_FIELDS.reduce((missingFields: any[], fieldConfig) => {
            const missingReason = this.getRenewBuyMissingReason(lead, fieldConfig);
            if (!missingReason) {
                return missingFields;
            }

            const hasKey = Object.prototype.hasOwnProperty.call(lead || {}, fieldConfig.fieldName);
            missingFields.push({
                fieldName: fieldConfig.fieldName,
                reason: missingReason,
                sourceType: fieldConfig.sourceType,
                sources: fieldConfig.sources || [],
                description: fieldConfig.description || "",
                receivedValue: hasKey ? lead[fieldConfig.fieldName] ?? null : null,
            });

            return missingFields;
        }, []);
    }

    private getRenewBuyMissingReason(lead: any, fieldConfig: RenewBuyAuditFieldConfig): string {
        if (!Object.prototype.hasOwnProperty.call(lead || {}, fieldConfig.fieldName)) {
            return "KEY_NOT_PRESENT";
        }

        const value = lead[fieldConfig.fieldName];
        if (value === null || value === undefined) {
            return "NULL_OR_UNDEFINED";
        }

        if (typeof value === "string" && this.isMissingStringValue(value)) {
            return "EMPTY_VALUE";
        }

        if (fieldConfig.treatEmptyArrayAsMissing && Array.isArray(value) && value.length === 0) {
            return "EMPTY_ARRAY";
        }

        return "";
    }

    private isMissingStringValue(value: string): boolean {
        const formattedValue = value.trim().toLowerCase();
        return ["", "null", "undefined", "null null", "undefined undefined"].includes(formattedValue);
    }

    private getRenewBuyAuditCondition(lead: IMotorLeadDoc) {
        return { audit_key: this.getRenewBuyAuditKey(lead) };
    }

    private getRenewBuyAuditKey(lead: IMotorLeadDoc): string {
        const ticketId = this.getAuditTicketId(lead) || "NA";
        const policyType = this.getRenewBuyAuditPolicyType(lead) || "NA";
        return `${ticketId}_${policyType}`;
    }

    private getAuditTicketId(lead: IMotorLeadDoc): number {
        return Number(lead?.itms_ticket_id || 0);
    }

    private getRenewBuyAuditPolicyType(lead: IMotorLeadDoc): string {
        if (lead?.renewal_policy_type) {
            return String(lead.renewal_policy_type);
        }
        if (lead?.prev_policy_type) {
            return String(lead.prev_policy_type);
        }
        const filters = this.parseJSON(String(lead?.filters || "{}"));
        return filters?.policyType ? String(filters.policyType) : "";
    }

    private parseJSON(str: string) {
        try {
            return JSON.parse(str);
        } catch {
            return {};
        }
    }
}
