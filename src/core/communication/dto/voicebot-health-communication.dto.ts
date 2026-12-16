import { IsArray, IsInt, IsNotEmpty, IsString } from "class-validator";

export class VoicebotHealthRnCommunicationDto {
    @IsNotEmpty()
    @IsInt()
    itms_ticket_id: number;

    @IsNotEmpty()
    @IsString()
    business_type: string;
}

export class VoicebotHealthBitlyCommunicationDto {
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
}
