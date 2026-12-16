import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";

enum PRODUCT_TYPES {
    MOTOR = "motor",
}
export class GetActionLinkPosParamDto {
    @ApiProperty({ enum: PRODUCT_TYPES })
    @IsNotEmpty()
    @IsEnum([PRODUCT_TYPES.MOTOR])
    productType: PRODUCT_TYPES;
}

export class GetActionLinkPosQueryDto {
    @IsString()
    lmwLeadId: string;

    @IsString()
    vehicleType: string;

    @IsString()
    bitlyUrl: string;

    @IsString()
    reqMedium: string;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    prevNcb?: number;

    @IsOptional()
    @IsString()
    currentBucket?: string;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    posRoleId?: number;
}

export class GetActionLinkB2CueryDto {
    @IsString()
    lmwLeadId: string;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    prevNcb?: number;

    @IsString()
    vehicleType: string;
}
