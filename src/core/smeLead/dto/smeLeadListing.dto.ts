import { IsNumber, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";

export class SMELeadListingDto {
    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    page?: number;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    limit?: number;

    @IsOptional()
    @IsString()
    productType?: string;

    @IsOptional()
    @IsString()
    startDate?: string;

    @IsOptional()
    @IsString()
    endDate?: string;

    @IsOptional()
    @IsString()
    searchBy?: string;

    @IsOptional()
    @IsString()
    searchValue?: string;

    @IsOptional()
    @IsString()
    status?: string;
}
