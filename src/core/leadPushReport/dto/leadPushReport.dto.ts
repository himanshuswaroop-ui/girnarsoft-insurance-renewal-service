import { Type } from "class-transformer";
import { IsInt, IsString } from "class-validator";

export class FetchLeadPushCountDto {
    @IsString()
    @Type(() => String)
    month: string;

    @IsString()
    @Type(() => String)
    year: string;

    @IsString()
    @Type(() => String)
    source: string;

    @IsInt()
    @Type(() => Number)
    insurerId: number;
}

export class FetchItmsFailedLeadPushDataDto {
    @IsString()
    @Type(() => String)
    month: string;

    @IsString()
    @Type(() => String)
    year: string;
}
