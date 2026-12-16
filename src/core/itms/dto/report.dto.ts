import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsNotEmpty, IsOptional } from "class-validator";
import { Constants } from "src/config/constants/constants";

export class GetEligibleLeadsBodyDto {}
export class GetEligibleLeadsParamsDto {
    @ApiProperty({ enum: Object.values(Constants.PRODUCT_TYPE_MAPPING) })
    @IsNotEmpty()
    @IsEnum([Constants.PRODUCT_TYPE_MAPPING.health, Constants.PRODUCT_TYPE_MAPPING.motor])
    productType: string;
}

export class GetEligibleLeadsQueryDto {
    @ApiProperty({ required: false })
    @IsOptional()
    startDate: string;

    @ApiProperty({ required: false })
    @IsOptional()
    endDate: string;
}

export interface InputDto<body, params, query> {
    body?: body;
    params?: params;
    query?: query;
}
