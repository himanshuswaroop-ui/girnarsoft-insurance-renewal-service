import { Type } from "class-transformer";
import { IsInt, IsNumber, IsOptional, IsString } from "class-validator";

export class HealthLeadDto {}

export class HealthLeadRepushDto {
    @IsNumber({})
    itms_ticket_id: number;
}

export class HealthLeadCountDto {
    @IsOptional()
    @IsString()
    @Type(() => String)
    month: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    year: number;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    insurer_id: number;
}
