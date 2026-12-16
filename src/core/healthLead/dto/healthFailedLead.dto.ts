import { Type } from "class-transformer";
import {
    IsEnum,
    IsNotEmpty,
    IsOptional,
    Length,
    Matches,
    MaxDate,
    MinDate,
    MinLength,
    Validate,
} from "class-validator";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
// import { DoesNotContainOnlyBlankSpaces } from 'src/lib/customClassValidationUtility.lib';

export class HealthFailedLeadDto {}
