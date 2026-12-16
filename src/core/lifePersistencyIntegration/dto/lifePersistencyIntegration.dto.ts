import { IsInt, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";

export class LifePersistencyReportQueryDto {
    @IsString()
    @IsNotEmpty()
    from_date: string;

    @IsString()
    @IsNotEmpty()
    to_date: string;

    @IsInt()
    @IsNotEmpty()
    @Type(() => Number)
    insurer_id: number;
}
