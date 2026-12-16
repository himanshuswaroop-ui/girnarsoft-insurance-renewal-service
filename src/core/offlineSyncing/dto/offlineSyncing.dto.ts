import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";

enum PRODUCT_TYPES {
    MOTOR = "motor",
    HEALTH = "health",
}

export class GetOfflineSyncingProcessParamDto {
    @ApiProperty({ enum: PRODUCT_TYPES })
    @IsNotEmpty()
    @IsEnum([PRODUCT_TYPES.MOTOR, PRODUCT_TYPES.HEALTH])
    productType: PRODUCT_TYPES;
}

export class GetOfflineSyncingProcessQueryDto {
    @ApiProperty({ required: false })
    @IsInt()
    @Type(() => Number)
    @IsOptional()
    limit: number;
}
