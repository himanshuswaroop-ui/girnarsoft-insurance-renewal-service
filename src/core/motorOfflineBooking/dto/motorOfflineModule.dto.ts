import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";
export class MotorOfflineBookingQueryDto {
    @ApiProperty({ required: false })
    @IsOptional()
    parsedData: any;
    @IsOptional()
    lmsData: any;
    @IsOptional()
    query: any;
}

export class UpdateLmsQueryDto {
    @ApiProperty({ required: false })
    @IsOptional()
    limit: number;
    @IsOptional()
    itmsTicketId: number;
    @IsOptional()
    @IsEnum(["1", "2", "3", "4"])
    pickedCount: string;
}

export class MotorOfflineDataDto {
    @IsOptional()
    @IsInt()
    @Type(() => Number)
    page_no: number;

    @IsOptional()
    @IsString()
    lms_id: string;

    @IsOptional()
    @IsString()
    itms_ticket_id: string;

    @IsOptional()
    @IsString()
    status: string;

    @IsOptional()
    @Type(() => Number)
    complete_data_required: number;

    @IsOptional()
    @IsString()
    projections: string;

    @IsOptional()
    @IsString()
    policy_number: string;
}
