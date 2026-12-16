import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";
import { Constants } from "src/config/constants/constants";

export class DialerBodyDto {
    @ApiProperty({ required: false })
    @IsOptional()
    customer_list_id: number;
    @ApiProperty({ enum: Constants.PRODUCT_TYPE_MAPPING })
    @IsNotEmpty()
    @IsEnum([
        Constants.PRODUCT_TYPE_MAPPING.health,
        Constants.PRODUCT_TYPE_MAPPING.motor,
        Constants.PRODUCT_TYPE_MAPPING.life,
    ])
    lob: string;
    @IsOptional()
    source: string;
    @IsOptional()
    dealer_list_id: number;
}

export class CustomerPushToDialerDto {
    @ApiProperty({ required: false })
    @IsOptional()
    limit: number;
    @IsOptional()
    itmsTicketId: number;
    @ApiProperty({ enum: Constants.PRODUCT_TYPE_MAPPING })
    @IsOptional()
    @IsEnum([
        Constants.PRODUCT_TYPE_MAPPING.health,
        Constants.PRODUCT_TYPE_MAPPING.motor,
        Constants.PRODUCT_TYPE_MAPPING.life,
    ])
    lob: string;
}

export class DealerPushToDealerDto {
    @ApiProperty({ required: false })
    @IsOptional()
    limit: number;
    @IsOptional()
    gcd_code: number;
}

export class SendEmailDto {
    @ApiProperty({ required: false })
    @IsOptional()
    limit: number;
    @IsOptional()
    doc_id: string;
}
