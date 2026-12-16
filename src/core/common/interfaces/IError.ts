export interface IError {
    code: string;
    message: string;
    detail: string;
    displayMessage: string;
    errCategory: string;
    errSubCategory: string;
    errSource: string;
}

export interface IErrorResponseBodyOptionalParams {
    errCategory?: string;
    errSource?: string;
    planId?: string;
    groupId?: string;
    proposalStatus?: number;
    proposalNumber?: string;
    policyNumber?: string;
    errSubCategory?: string;
}
