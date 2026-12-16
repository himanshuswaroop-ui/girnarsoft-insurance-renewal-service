import { Type } from "class-transformer";
import { IsIn, IsOptional } from "class-validator";
import { Constants } from "src/config/constants/constants";

export class HealthRenewalTaggingRepushDto {
    // current repush_attempts value to pick: 0 (default) = leads > 48h old, 1 = leads > 5 days old (final retry)
    @IsOptional()
    @Type(() => Number)
    @IsIn(Object.keys(Constants.HEALTH_RENEWAL_TAGGING_REPUSH_DELAY_HOURS_BY_ATTEMPT).map(Number))
    attempt?: number;
}
