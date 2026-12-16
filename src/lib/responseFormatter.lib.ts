import {
    IErrorResponseBody,
    IErrorResponseBodyOptionalParams,
    IErrorResponseFormat,
} from "./interfaces/response-format.interface";

export class ResponseFormatter {
    public static getFormattedError(
        code: string,
        message: string,
        detail = "",
        displayMessage = "",
    ): IErrorResponseBody {
        const errorObject: IErrorResponseBody = {
            code: "",
            message: "",
            detail: "",
            displayMessage: "",
        };

        errorObject.code = code;
        errorObject.message = message;
        errorObject.detail = detail ? detail : message;
        errorObject.displayMessage = displayMessage ? displayMessage : message;
        return errorObject;
    }

    public static getErrorResponse(httpErrorCode: number, errorObject: IErrorResponseBody): IErrorResponseFormat {
        const returnErrorObject: IErrorResponseFormat = {
            status: 0,
            body: [],
        };
        let errorArray: IErrorResponseBody[] = [];

        if (Array.isArray(errorObject)) {
            errorArray = errorObject;
        } else {
            errorArray.push(errorObject);
        }

        returnErrorObject.status = httpErrorCode;
        returnErrorObject.body = errorArray;

        return returnErrorObject;
    }
    public static getErrorResponseWithBody(
        httpErrorCode: number,
        code: string,
        message: string,
        detail = "",
        displayMessage = "",
        options: IErrorResponseBodyOptionalParams = {},
    ): IErrorResponseFormat {
        const errorObject = this.getFormattedError(code, message, detail, displayMessage);
        return this.getErrorResponse(httpErrorCode, errorObject);
    }
}
