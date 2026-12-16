import { IsNotEmpty, IsOptional, IsString } from "class-validator";

export class UpdateRenewalStatusDto {
    @IsString()
    @IsNotEmpty()
    status: string;

    @IsString()
    @IsNotEmpty()
    updatedBy: string;

    @IsOptional()
    @IsString()
    remarks: string;
}
