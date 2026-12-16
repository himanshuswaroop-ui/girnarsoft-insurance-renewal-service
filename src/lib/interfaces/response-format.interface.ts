export interface ISuccessResponseFormat {
    status: number;
    displayMessage: string;
    body: any;
}
export interface IErrorResponseBodyOptionalParams {
    errCategory?: string;
    planId?: string;
    proposalStatus?: number;
    errorObj?: Record<string, unknown>;
}

export interface IErrorResponseBody extends IErrorResponseBodyOptionalParams {
    code: string;
    message: string;
    displayMessage: string;
    detail: string;
}

export interface IErrorResponseFormat {
    status: number;
    body: IErrorResponseBody[];
}
