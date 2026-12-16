import { IsOptional, IsString } from "class-validator";

export class HealthRenewalTaggingFailedDownloadDto {
    @IsOptional()
    @IsString()
    startDate: string;

    @IsOptional()
    @IsString()
    endDate: string;
}
