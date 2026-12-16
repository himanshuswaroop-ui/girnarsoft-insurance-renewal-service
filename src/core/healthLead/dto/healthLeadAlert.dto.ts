import { IsString } from "class-validator";

export class HealthLeadAlertDto {
    @IsString({})
    start_date: string;

    @IsString({})
    end_date: string;
}
