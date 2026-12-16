import { IsNotEmpty, IsInt } from "class-validator";
import { Type } from "class-transformer";

export class HealthCustomerPolicyDetailsDto {
    @IsNotEmpty({ message: "itms_ticket_id is required", context: { code: "HCPD001" } })
    @IsInt({ message: "itms_ticket_id must be a number", context: { code: "HCPD002" } })
    @Type(() => Number)
    itms_ticket_id: number;
}
