import { IsBoolean, IsDate, IsInt, IsNotEmpty, IsNumber, IsString } from "class-validator";

export class MotorLeadValidationDto {
    @IsNotEmpty()
    itms_ticket_id: number;

    @IsNotEmpty()
    mobile_number: string;

    @IsNotEmpty()
    @IsString()
    customer_name: string;

    @IsNotEmpty()
    @IsString()
    customer_email: string;

    @IsNotEmpty()
    @IsString()
    registration_number: string;
}
