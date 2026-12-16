import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString } from "class-validator";

export class RenewalNoticeReportsDto {
    @IsString()
    start_date: string;

    @IsString()
    end_date: string;

    @IsString()
    business_type: string;

    @IsInt()
    @IsOptional()
    @Type(() => Number)
    cron_code: string;

    @IsString()
    @IsOptional()
    status: string;

    @IsString()
    @IsOptional()
    retry: string;
}

export class RenewalNoticeInsurerWiseReportsDto {
    @IsString()
    rn_month: string;

    @IsInt()
    @Type(() => Number)
    rn_year: number;

    @IsInt()
    @Type(() => Number)
    business_type: number;

    @IsOptional()
    @Type(() => String)
    vehicle_type?: string;

    @IsOptional()
    @Type(() => String)
    previous_policy_type?: string;
}
