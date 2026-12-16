export interface ILooseObject {
    [key: string]: any;
}

export interface IRequestOptions {
    url: string;
    data: ILooseObject;
    headers: ILooseObject;
    timeout: number;
}
