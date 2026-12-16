declare namespace Express {
    export interface Request {
        __apiLogRequestId?: string;
    }
}
