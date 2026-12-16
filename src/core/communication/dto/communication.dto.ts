// Use this for common communication dto, create different dto files for different communication types
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsDate, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Matches } from "class-validator";
import { Constants } from "src/config/constants/constants";

const PRODUCT_TYPES = {
    MOTOR: Constants.PRODUCT_TYPE_MAPPING.motor,
    HEALTH: Constants.PRODUCT_TYPE_MAPPING.health,
    SME: Constants.PRODUCT_TYPE_MAPPING.sme,
};

export class LeadCommunicationDto {
    @IsInt()
    @Type(() => Number)
    remaining_days: number;

    @IsOptional()
    @IsDate()
    @Type(() => Date)
    push_date?: Date;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    itms_ticket_id?: number;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    communication_medium?: number;
}

export class LeadCommunicationParamsDto {
    // @IsEnum([Constants.PRODUCT_TYPE_MAPPING.motor, Constants.PRODUCT_TYPE_MAPPING.health])
    @ApiProperty({ enum: Object.values(PRODUCT_TYPES) })
    @IsNotEmpty()
    @IsEnum(Object.values(PRODUCT_TYPES))
    productType: (typeof PRODUCT_TYPES)[keyof typeof PRODUCT_TYPES];
}

export class CommunicationsReportsDto {
    @IsString()
    @Type(() => String)
    communication_date: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    communication_medium: number;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    frequency: number;

    @IsOptional()
    @IsString()
    @Type(() => String)
    business_source: string;
}

export class PartnerCommunicationTrackDto {
    @ApiProperty({ enum: Object.values(PRODUCT_TYPES) })
    @IsNotEmpty()
    @IsEnum(Object.values(PRODUCT_TYPES))
    productType: (typeof PRODUCT_TYPES)[keyof typeof PRODUCT_TYPES];

    @IsString()
    id: string;
}

export class PartnerCommunicationTrackQueryDto {
    @IsOptional()
    @IsBoolean()
    @Type(() => Boolean)
    sheetDownload: boolean;
}

export class UploadWhatsAppB2BCommunicationQueryDto {}

export class WhatsappB2BCommunicationParamsDto {
    @ApiProperty({ enum: Object.values(PRODUCT_TYPES) })
    @IsNotEmpty()
    @IsEnum(Object.values(PRODUCT_TYPES))
    productType: (typeof PRODUCT_TYPES)[keyof typeof PRODUCT_TYPES];
}

export class WhatsappB2BCommunicationQueryDto {
    @IsInt()
    @IsOptional()
    @Type(() => Number)
    limit: number;

    @IsString()
    @IsOptional()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "push_date must be in the format YYYY-MM-DD" })
    push_date: string;
}
export class WhatsappB2BCommunicationHeadersDto {
    @IsString()
    authorization: string;
}

export class RenewalChatbotAdvisorConnectDto {
    @IsOptional()
    @IsString()
    @Type(() => String)
    product: string;

    @IsString()
    @Type(() => String)
    leadId: string;

    @IsOptional()
    @IsString()
    @Type(() => String)
    dealerId: string;

    @IsString()
    @Type(() => String)
    partnerEmail: string;

    @IsString()
    @Type(() => String)
    gcdCode: string;

    @IsString()
    @Type(() => String)
    queryKey: string;

    @IsString()
    @Type(() => String)
    caseType: string;

    @IsString()
    @Type(() => String)
    caseValue: string;
}

export class B2BCustomerCommunicationDto {
    @IsInt()
    @Type(() => Number)
    remaining_days: number;

    @IsOptional()
    @IsString()
    @Type(() => String)
    motor_lead_id?: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    limit?: number;
}

export class ProcessB2BOutboxEventsDto {
    @IsOptional()
    @IsString()
    @Type(() => String)
    outbox_event_id?: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    limit?: number;
}
