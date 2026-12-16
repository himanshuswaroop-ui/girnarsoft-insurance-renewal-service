import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";
import { Constants } from "src/config/constants/constants";

const PRODUCT_TYPES = {
    MOTOR: Constants.PRODUCT_TYPE_MAPPING.motor,
    HEALTH: Constants.PRODUCT_TYPE_MAPPING.health,
};

export class BitlyAutoGenConsumeData {
    @IsString()
    @IsNotEmpty()
    id: string;

    @ApiProperty({ enum: Object.values(PRODUCT_TYPES) })
    @IsNotEmpty()
    @IsEnum(Object.values(PRODUCT_TYPES))
    productType: (typeof PRODUCT_TYPES)[keyof typeof PRODUCT_TYPES];

    @IsNumber()
    @IsNotEmpty()
    insurer_id: number;

    @IsNumber()
    @IsNotEmpty()
    itms_ticket_id: number;

    @IsString()
    @IsNotEmpty()
    prev_policy_number: string;

    @IsString()
    @IsNotEmpty()
    policy_end_date: string;

    @IsString()
    @IsNotEmpty()
    templateUrl: string;

    @IsString()
    @IsOptional()
    proposer_dob: string;

    @IsString()
    @IsOptional()
    reg_no?: string;
}
