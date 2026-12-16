import { Transform, Type } from "class-transformer";
import { IsBoolean, IsDateString, IsInt, IsOptional, Min } from "class-validator";

export class EnqueuePypAddonParsingDto {
    @IsOptional()
    @IsInt()
    @Min(1)
    @Type(() => Number)
    itms_ticket_id?: number;

    @IsOptional()
    @IsDateString()
    start_date?: string;

    @IsOptional()
    @IsDateString()
    end_date?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    @Type(() => Number)
    limit?: number;

    @IsOptional()
    @IsBoolean()
    @Transform(({ value }) => (value === "true" ? true : value === "false" ? false : value))
    force = false;
}
