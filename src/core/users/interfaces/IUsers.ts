import { Request } from "express";

export interface IHealthLead {
    find(req: Request): Promise<any>;
}

export interface IUsersDoc {
    username: string;
    roleKey: string;
    firstName: string;
    lastName: string;
    status: boolean;
    token: string;
    googleTokenInfo: any;
}

export interface ILoginReq {
    provider: string;
    token: string;
}

export interface IZohoLoginReq {
    code: string;
}

export interface IAuthenticatedUser {
    user: string;
    role: string;
    iat: number;
}
