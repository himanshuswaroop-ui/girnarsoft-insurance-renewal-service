import { IsBoolean, IsDate, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Matches } from "class-validator";
import { Type } from "class-transformer";

export class CommunicationReportDto {
    @IsString()
    searchBy: string;

    @IsString()
    start_date: string;

    @IsString()
    end_date: string;

    @IsInt()
    @Type(() => Number)
    communication_medium: number;

    @IsString()
    communication_campaign: string;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    itms_id: number;

    @IsOptional()
    @IsString()
    view_type: string;
}

export class GetCommunicationLogDto {
    @IsInt()
    @Type(() => Number)
    itms_id: number;

    @IsInt()
    @Type(() => Number)
    communication_medium: number;

    @IsInt()
    @IsOptional()
    @Type(() => Number)
    frequency_type: number;

    @IsString()
    communication_campaign: string;

    @IsOptional()
    @IsDate()
    @Type(() => Date)
    sent_date?: Date;
}
