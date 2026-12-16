import { IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";

export class VoicebotMotorRnCommunicationDto {
    @IsNotEmpty()
    @IsInt()
    itms_ticket_id: number;

    @IsNotEmpty()
    @IsString()
    business_type: string;
}

export class VoicebotMotorBitlyCommunicationDto {
    @IsNotEmpty()
    @IsInt()
    itms_ticket_id: number;

    @IsNotEmpty()
    @IsString()
    business_type: string;

    @IsNotEmpty()
    @IsArray()
    @IsString({ each: true })
    communication_mediums: string[];

    @IsOptional()
    @IsInt()
    @Min(1)
    insurer_id?: number;

    @IsOptional()
    @IsInt()
    @Min(1)
    plan_id?: number;
}
