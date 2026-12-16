// tslint:disable-next-line:no-var-requires
// eslint-disable-next-line @typescript-eslint/no-var-requires
const jwt = require("jsonwebtoken");
import { ForbiddenException, Injectable, NestMiddleware, UnauthorizedException } from "@nestjs/common";
import { NextFunction, Request, Response } from "express";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";

@Injectable()
export class AuthorizeMiddleware implements NestMiddleware {
    private allowedRoles: string[] = [];

    setRoles(roles: string[]) {
        this.allowedRoles = roles;
    }

    constructor() {
        this.use = this.use.bind(this);
    }

    use = async (req: Request, res: Response, next: NextFunction) => {
        const token = req.headers.authorization?.replace("Bearer ", "");
        try {
            if (!token) {
                throw new UnauthorizedException("No token provided");
            }
            const decoded = jwt.verify(token, process.env.SECRET_KEY);
            if (this.allowedRoles.length && !this.allowedRoles.includes(decoded.role)) {
                throw new ForbiddenException("Operation not allowed");
            }
            // tslint:disable-next-line
            req["user"] = decoded;
            next();
        } catch (err) {
            next(new ForbiddenException("Access Denied", err.message));
        }
    };

    async getJWTUserDetails(authorization: string) {
        try {
            const token = authorization?.replace("Bearer ", "");
            const decoded = jwt.verify(token, process.env.SECRET_KEY);
            return decoded?.user;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("AMDW0001", MessageConstants.INTERNAL_ERROR, JSON.stringify(error)),
            );
        }
    }
}

export function createTokenMiddleware(allowedRoles: string[]): AuthorizeMiddleware {
    const middleware = new AuthorizeMiddleware();
    middleware.setRoles(allowedRoles);
    return middleware;
}
