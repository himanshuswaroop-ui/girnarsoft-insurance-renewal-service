import { IsEnum, IsMongoId, IsNotEmpty, IsOptional } from "class-validator";

export enum LeadSourceEnum {
    SMS = "sms",
    WHATSAPP = "whatsapp",
    EMAIL = "email",
}

export class SMELeadDetailsDto {
    @IsNotEmpty()
    @IsMongoId()
    leadId: string;

    @IsOptional()
    @IsEnum(LeadSourceEnum)
    source: LeadSourceEnum;
}
