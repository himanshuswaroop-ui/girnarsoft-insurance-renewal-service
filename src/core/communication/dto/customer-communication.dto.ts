import { IsNotEmpty, IsString, IsIn, IsEmail, IsOptional, IsEnum } from "class-validator";

export enum CommunicationType {
    BITLY_LINK = "BITLY_LINK",
    RENEWAL_NOTICE = "RENEWAL_NOTICE",
    PAYMENT_LINK = "PAYMENT_LINK",
    ONLINE_LINK = "ONLINE_LINK",
}

export class CustomerRnBitlyReqDto {
    @IsString()
    @IsNotEmpty()
    prev_request_id: string;

    @IsString()
    @IsNotEmpty()
    @IsIn(["motor", "health"], {
        message: "productType must be either 'motor' or 'health'",
    })
    productType: string;

    @IsString()
    @IsNotEmpty()
    @IsEnum(CommunicationType, {
        message: "sentType must be one of BITLY_LINK, RENEWAL_NOTICE, PAYMENT_LINK, ONLINE_LINK",
    })
    sentType: CommunicationType;

    @IsEmail()
    @IsNotEmpty()
    customer_email: string;

    @IsString()
    @IsOptional()
    business_type: string; // B2B or B2C

    @IsString()
    @IsOptional()
    payment_link_url: string;

    @IsString()
    @IsOptional()
    b2b_customer_online_link: string;
}
