import { ArrayNotEmpty, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";
import { Transform, Type } from "class-transformer";

/**
 * Request body of the advanced bot quotes api. Mirrors what arrow-head sends to the
 * voicebot orchestrator, which forwards it here untouched.
 */
export class MotorAdvancedBotQuotesDto {
    @IsNotEmpty({ message: "uniq_id is required", context: { code: "MABQV001" } })
    @IsString({ message: "uniq_id must be a string", context: { code: "MABQV002" } })
    uniq_id: string;

    /**
     * Only a real true, or the string "true", turns this on. @Type(() => Boolean) cannot be
     * used here: it compiles to Boolean(value), and Boolean("false") is true - a caller sending
     * the string "false" would silently take the before_call=true branch and poll for 30s
     * instead of returning inside the 5s window. Anything unrecognised falls back to false,
     * which is the cheaper path.
     */
    @IsOptional()
    @Transform(({ value }) => value === true || value === "true")
    @IsBoolean({ message: "before_call must be a boolean", context: { code: "MABQV003" } })
    before_call?: boolean = false;

    @IsOptional()
    @IsArray({ message: "addons must be an array of strings", context: { code: "MABQV004" } })
    @IsString({ each: true, message: "addons must be an array of strings", context: { code: "MABQV005" } })
    addons?: string[];

    @IsOptional()
    @IsNumber({}, { message: "idv must be a number", context: { code: "MABQV006" } })
    @Type(() => Number)
    idv?: number = 0;

    @IsOptional()
    @Type(() => Number)
    @IsIn([0, 1], {
        message: "isPrevPolicyClaimed must be either 0 or 1",
    })
    isPrevPolicyClaimed?: number = 0;

    @IsOptional()
    @IsArray({ message: "skip_insurers must be an array of numbers", context: { code: "MABQV007" } })
    @IsInt({ each: true, message: "skip_insurers must be an array of numbers", context: { code: "MABQV008" } })
    @Type(() => Number)
    skip_insurers?: number[];
}
