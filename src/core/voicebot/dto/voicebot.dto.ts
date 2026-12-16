import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString } from "class-validator";

export class GetHealthPremiumDataDto {
    @IsInt()
    @IsOptional()
    @Type(() => Number)
    itms_ticket_id: number;

    @IsString()
    @IsOptional()
    @Type(() => String)
    lead_id: string;

    @IsInt()
    @IsOptional()
    @Type(() => Number)
    is_renewal_health_lms: number; // 0 for no, 1 for yes
}

export class GetMotorLeadPremiumDto {
    @IsString()
    businessSource: string;

    @IsString()
    leadId: string;
}

export class GetMotorPremiumDataDto {
    @IsString()
    @IsOptional()
    @Type(() => String)
    uniq_id: string;

    @IsInt()
    @IsOptional()
    @Type(() => Number)
    itms_ticket_id: number;

    @IsString()
    @IsOptional()
    lmw_mongo_id: string;
}
