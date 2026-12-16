import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString } from "class-validator";

export class NudgesConsumedData {
    @IsString()
    channelIamId: string;

    @IsOptional()
    @IsString()
    dealerId?: string;
}

export class NudgesInitQueryParam {
    @IsOptional()
    @IsInt()
    @Type(() => Number)
    limit: number;
}
