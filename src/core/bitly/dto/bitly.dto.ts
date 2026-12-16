import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";
import { Constants } from "src/config/constants/constants";

export class UploadBitlyQueryDto {
    @ApiProperty({ required: false })
    @IsOptional()
    transactionId: string;
}

export class BitlyDataDto {
    @IsOptional()
    @IsInt()
    @Type(() => Number)
    page_no: number;

    @IsOptional()
    @IsInt()
    @Type(() => Number)
    limit: number;

    @IsString({})
    @IsOptional()
    policy_number: string;

    @IsString({})
    @IsOptional()
    ticket_id: string;

    @IsString({})
    @IsOptional()
    lob: string;

    @IsString({})
    @IsOptional()
    status: string;
    @IsString({})
    @IsOptional()
    startDate: string;

    @IsString({})
    @IsOptional()
    endDate: string;

    @IsOptional()
    @IsString({})
    is_data_for_export: string;
}

const PRODUCT_TYPES = {
    MOTOR: Constants.PRODUCT_TYPE_MAPPING.motor,
    HEALTH: Constants.PRODUCT_TYPE_MAPPING.health,
};

export class GetBitlyProcessParamDto {
    @ApiProperty({ enum: Object.values(PRODUCT_TYPES) })
    @IsNotEmpty()
    @IsEnum(Object.values(PRODUCT_TYPES))
    productType: (typeof PRODUCT_TYPES)[keyof typeof PRODUCT_TYPES];
}

export class BitlySheetListDto {
    @IsString()
    @IsOptional()
    startDate: string;

    @IsString()
    @IsOptional()
    endDate: string;
}

export class BitlyProcessQuery {
    @IsOptional()
    @IsInt()
    @Type(() => Number)
    limit: number;
}
