import { IsArray, IsInt, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";

export class RenewalNoticeParamDto {
    @IsInt()
    @IsOptional()
    @Type(() => Number)
    insurer_id: number;

    @IsInt()
    @IsOptional()
    @Type(() => Number)
    itms_flag: number;

    @IsInt()
    @IsOptional()
    @Type(() => Number)
    broker_id: number;

    @IsInt()
    @IsOptional()
    @Type(() => Number)
    file_type: number;

    @IsString()
    @IsOptional()
    @Type(() => String)
    business_type: string;

    @IsString()
    @Type(() => String)
    rn_month: string;

    @IsString()
    @Type(() => String)
    rn_year: string;
}

export class InsertSplitPdfsDataDto {
    @IsArray()
    @IsOptional()
    @IsString({ each: true })
    data: string[];

    @IsString()
    split_id: string;

    @IsString()
    @IsOptional()
    errors: string;
}

export class RenewalNoticeRequestQueryDto {
    @IsOptional()
    @Type(() => Number)
    limit: number;
}

export class RenewalNoticeMotorAPIRequestQueryDto {
    @IsOptional()
    @Type(() => Number)
    limit: number;

    @IsOptional()
    @Type(() => Number)
    insurer_id: number;

    @IsOptional()
    @IsString()
    policy_end_date: string;

    @IsOptional()
    @Type(() => Number)
    expired_in_days: number;

    @IsOptional()
    @Type(() => Number)
    itms_ticket_id: number;
}
