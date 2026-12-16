import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString } from "class-validator";
import { Constants } from "src/config/constants/constants";

export class HealthLeadReportDto {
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
    id: string;

    @IsString({})
    @IsOptional()
    ticket_id: string;

    @IsString({})
    @IsOptional()
    status: string;

    @IsString({})
    @IsOptional()
    projections: string;

    @IsString({})
    @IsOptional()
    startDate: string;

    @IsString({})
    @IsOptional()
    endDate: string;

    @IsString({})
    @IsOptional()
    b2cLeads: string;

    @IsString({})
    @IsOptional()
    @IsIn([Constants.businessSource.B2B, Constants.businessSource.B2C])
    business: string;

    @IsString({})
    @IsOptional()
    request_source: string;

    @IsString({})
    @IsOptional()
    @IsIn(["customer", "partner"])
    type: string;
}
