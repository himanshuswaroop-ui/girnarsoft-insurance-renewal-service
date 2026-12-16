export interface IHealthPlanFeaturesData {
    plan_id: string;
    ncb_value: string;
    feature_list_1: string;
    feature_list_2: string;
    feature_list_3: string;
    si_upper_cap: string;
    si_calculation: string;
    uploaded_by?: string;
    uploaded_at?: Date;
}

export interface ICsvValidationResult {
    isValid: boolean;
    data: IHealthPlanFeaturesData[];
    totalRows: number;
    errors?: string[];
}
