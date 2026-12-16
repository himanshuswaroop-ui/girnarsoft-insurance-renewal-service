import { Type } from "class-transformer";
import { IsInt, IsNumber, IsOptional, IsString } from "class-validator";

export class SMELeadReportDto {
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

    @Type(() => Number)
    @IsOptional()
    complete_data_required: number;

    @IsString({})
    @IsOptional()
    status: string;
}

export class SmeLeadRepushDto {
    @IsNumber({})
    itms_ticket_id: number;
}
