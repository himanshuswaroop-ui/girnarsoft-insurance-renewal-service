import { Type } from "class-transformer";
import { IsInt, IsString } from "class-validator";

export class B2CLostRenewalsQueryDto {
    @IsInt()
    @Type(() => Number)
    remaining_days: number;

    @IsString()
    medium: string;
}
