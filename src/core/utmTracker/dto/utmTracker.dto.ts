import { Type } from "class-transformer";
import { IsEnum, IsNumber, IsOptional, IsString } from "class-validator";

export enum BusinessType {
    B2B = "B2B",
    B2C = "B2C",
}

export class UtmTrackerRequestDto {
    @IsString()
    link: string;

    @IsString()
    leadId: string;

    @IsNumber()
    itms_ticket_id: number;

    @IsString()
    utm_campaign: string;

    @IsString()
    utm_source: string;

    @IsString()
    utm_medium: string;

    @IsOptional()
    utm_custom_params: any;
}

export class UtmRedirectReqDto {
    @IsString()
    id: string;
}

export class B2BMotorRenewalPaymentDetailsReqDto {
    @IsNumber()
    @Type(() => Number)
    itms_ticket_id: number;

    @IsOptional()
    @IsEnum(BusinessType)
    business_type?: BusinessType;

    @IsOptional()
    @IsString()
    utm_campaign?: string;
}
