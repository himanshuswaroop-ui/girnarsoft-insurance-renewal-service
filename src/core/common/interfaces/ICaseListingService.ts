export interface ICaseCountRequest {
    filters: IFiltersCount;
    medium: string;
    isRenewal: boolean;
}

export interface IFiltersCount {
    policyExpiryDateRange: IDateRange;
    leadsExpiryDateRange: IDateRange;
    previousPolicyNumber: string;
    isRAP?: number;
    channelIamId: string;
    source?: string;
    dealerId: string;
}

export interface IDateRange {
    startDate: string;
    endDate: string;
}

export interface ICaseCountData {
    productType: string;
    policyExpiryDateRange: IDateRange;
    leadsExpiryDateRange: IDateRange;
    channelIamId: string;
    dealerId: string;
    medium?: string;
    source?: string;
    isRap?: number;
    previousPolicyNumber?: string;
}

export interface ICaseListingRequest {
    filters: IFiltersList;
    medium: string;
    isRenewal: boolean;
    limit: number;
    projections: string;
}

export interface IFiltersList extends IFiltersCount {
    bucket?: string;
}

export interface ICaseListingData {
    productType: string;
    policyExpiryDateRange: IDateRange;
    leadsExpiryDateRange: IDateRange;
    channelIamId: string;
    dealerId: string;
    medium?: string;
    source?: string;
    isRap?: number;
    previousPolicyNumber?: string;
    bucket?: string;
    limit?: number;
    projections?: string;
}
