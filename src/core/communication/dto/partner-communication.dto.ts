import { PickType } from "@nestjs/mapped-types";
import { Transform, Type } from "class-transformer";
import { IsArray, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";

export class InitPartnerDataQueryDto {
    @IsInt()
    @IsOptional()
    @Type(() => Number)
    limit: number;

    @IsString()
    frequency: string;

    @IsString()
    @IsOptional()
    startDate: string;

    @IsString()
    @IsOptional()
    endDate: string;

    @IsArray()
    @IsNumber({}, { each: true }) // Validate each element in the array as a number
    @Transform(({ value }) => {
        // Split the comma-separated string into an array and convert each element to a number
        return typeof value === "string" ? value.split(",").map(Number) : value;
    })
    @IsOptional()
    dealerArray: number[];
}

export class PrepPartnerDataQueryDto {
    @IsInt()
    @IsOptional()
    @Type(() => Number)
    limit: number;
}

export class SendPartnerDataQueryDto {
    @IsInt()
    @IsOptional()
    @Type(() => Number)
    limit: number;

    @IsString()
    @IsOptional()
    trigger: string;
}

export class PartnerBaseCommReqDto {
    @IsNotEmpty()
    @Type(() => Number)
    dealer_id: number;

    @IsString()
    @IsOptional()
    start_date: string;

    @IsString()
    @IsOptional()
    end_date: string;

    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    reg_nos: string[];

    @IsString()
    @IsNotEmpty()
    @IsIn(
        [
            "voicebot_bitly_mail",
            "voicebot_rn_mail",
            "voicebot_base_mail",
            "ulms_partner_base",
            "ulms_partner_rn_bitly",
            "renewal_health_lms_partner_base",
            "renewal_health_lms_partner_rn_bitly",
            "renewal_health_voicebot_partner_base",
            "renewal_health_voicebot_rn_bitly",
        ],
        {
            message: "mail_type must be one of config values",
        },
    )
    mail_type: string;

    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    lmw_mongo_ids: string[];

    @IsString()
    @IsOptional()
    partner_email: string;
}

export class RenewalPartnerMailReqDto {
    @IsString()
    @IsOptional()
    reg_no: string;

    @IsString()
    @IsOptional()
    policy_no: string;

    @IsInt()
    @Type(() => Number)
    dealer_id: number;

    @IsString()
    productType: string;
}

export class PaymentLinkPartnerMailReqDto extends PickType(RenewalPartnerMailReqDto, [
    "reg_no",
    "policy_no",
    "dealer_id",
    "productType",
] as const) {}
