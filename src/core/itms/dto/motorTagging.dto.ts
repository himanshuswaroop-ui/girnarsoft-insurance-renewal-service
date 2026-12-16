import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, Matches } from "class-validator";

export class MotorTaggingReconQueryDto {
    @ApiProperty({ required: false, description: "Target booking date in YYYY-MM-DD format" })
    @IsOptional()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "date must be in YYYY-MM-DD format" })
    date?: string;
}
