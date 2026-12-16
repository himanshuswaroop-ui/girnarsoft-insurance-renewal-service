import { IsNotEmpty, IsOptional, IsString } from "class-validator";

export class CustomerPolicyDetailsDto {
    @IsOptional()
    @IsString({ message: "prev_request_id must be a string", context: { code: "CPD001" } })
    prev_request_id?: string;

    @IsOptional()
    @IsString({ message: "registration_number must be a string", context: { code: "CPD002" } })
    registration_number?: string;
}
