import { IsBoolean, IsNotEmpty, IsNumber, IsNumberString, IsOptional, IsString } from "class-validator";

export class RenewalIntimationSubmissionDto {
    @IsNotEmpty()
    @IsString()
    leadId: string;

    @IsNotEmpty()
    @IsBoolean()
    updatePolicy: boolean;

    @IsOptional()
    @IsNumber()
    proposedSumInsured: number;

    @IsOptional()
    @IsString()
    hypothecation: string;

    @IsOptional()
    @IsString()
    notes: string;

    @IsNotEmpty()
    @IsBoolean()
    claimClosure: boolean;

    @IsOptional()
    @IsString()
    claimDetails: string;
}
