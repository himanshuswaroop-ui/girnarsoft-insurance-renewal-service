import { IsOptional, IsString } from "class-validator";

export class BitlyCountQueryDto {
    @IsOptional()
    @IsString()
    month?: string;

    @IsOptional()
    @IsString()
    year?: string;

    @IsOptional()
    @IsString()
    source?: string;

    @IsOptional()
    @IsString()
    policy_type?: string;

    @IsOptional()
    @IsString()
    vehicle_type?: string;

    @IsOptional()
    @IsString()
    itms_ticket_id?: string;
}
