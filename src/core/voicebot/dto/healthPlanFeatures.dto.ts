import { IsString } from "class-validator";

export class HealthPlanFeaturesUploadDto {
    @IsString()
    plan_id: string;

    @IsString()
    ncb_value: string;

    @IsString()
    feature_list_1: string;

    @IsString()
    feature_list_2: string;

    @IsString()
    feature_list_3: string;
}

export class HealthPlanFeaturesResponseDto {
    success: boolean;
    message: string;
    data?: {
        totalRows: number;
        insertedRows: number;
        errors?: string[];
    };
}
