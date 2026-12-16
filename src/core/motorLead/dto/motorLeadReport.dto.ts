import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, IsString, IsIn } from "class-validator";

export class MotorLeadListDto {
    @IsString({})
    @IsOptional()
    ticket_id: string;

    @IsString({})
    @IsOptional()
    registration_number: string;

    @IsString({})
    @IsOptional()
    id: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    page_no: number;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    limit: number;

    @Type(() => Number)
    @IsOptional()
    complete_data_required: number;

    @IsString()
    @IsOptional()
    projections: string;

    @IsString({})
    @IsOptional()
    status: string;

    @IsOptional()
    startDate: string | Date;

    @IsOptional()
    endDate: string | Date;

    @IsString({})
    @IsOptional()
    business_source: string;

    @IsString({})
    @IsOptional()
    vehicle_category: string;

    @IsString({ each: true })
    @IsOptional()
    prev_policy_type: string | string[];

    @IsOptional()
    @IsBoolean()
    @Type(() => Boolean)
    specificDealerCases: boolean;

    @IsString({})
    @IsOptional()
    request_source: string;

    @IsString({})
    @IsOptional()
    @IsIn(["customer", "partner"])
    type: string;
}

export class MotorLeadReportDto {
    @IsOptional()
    @IsInt()
    @Type(() => Number)
    page_no: number;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    limit: number;

    @IsString({})
    @IsOptional()
    lead_id: string;

    @IsString({})
    @IsOptional()
    id: string;

    @IsString({})
    @IsOptional()
    ticket_id: string;

    @IsString({})
    @IsOptional()
    registration_number: string;

    @Type(() => Number)
    @IsOptional()
    complete_data_required: number;

    @IsString({})
    @IsOptional()
    status: string;

    @IsOptional()
    startDate: string | Date;

    @IsOptional()
    endDate: string | Date;

    @IsString()
    @IsOptional()
    projections: { [key: string]: number };

    @IsString({})
    @IsOptional()
    b2cLeads: string;
}
