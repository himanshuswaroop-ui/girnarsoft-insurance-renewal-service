import { Injectable } from "@nestjs/common";
import { UsersRepository } from "../repositories/users.repository";
import { ILoginReq, IZohoLoginReq } from "../interfaces/IUsers";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import jwt = require("jsonwebtoken");
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { ServiceError } from "src/decorators/service-error.decorator";

@Injectable()
export class UsersService {
    constructor(
        private usersRepository: UsersRepository,
        private thirdPartyLogService: ThirdPartyApiLogService,
        private thirdPartyUtility: ThirdPartyUtility,
        private configRepository: ConfigRepository,
    ) {}

    private readonly ZOHO_CONFIGS = Constants.THIRD_PARTY_SERVICE_URL.ZOHO_ACCOUNTS;

    @ServiceError("USER001", "User Login Failed")
    async processLogin(data: ILoginReq) {
        console.log("🚀 ~ UsersService ~ processLogin ~ data:", data);
        let email: string;
        if (data.provider === "google") {
            const googleResponse = await this.authenticateGoogleToken(data);
            email = googleResponse.email;
        } else if (data.provider === "zoho") {
            const zohoResponse = await this.authenticateZohoCode(data.token);
            email = zohoResponse.email;
        } else {
            throw MessageConstants.AUTHENTICATION_FAILED;
        }

        const userData = await this.usersRepository.find({ username: email });
        const conditions = {
            config_name: Constants.DB_CONFIG_KEYS.USER_DASHBOARD_PERMISSIONS_CONFIG,
        };

        const configPermissionsData: any = await this.configRepository.find(conditions);
        const ROLE_PERMISSIONS = configPermissionsData[0]?.config_value?.permissions;

        const permissionsForUser = ROLE_PERMISSIONS.find((obj) => obj.roleKey === userData[0].roleKey);
        const tokenWithRole = await this.generateJWT(userData[0].username, userData[0].roleKey);
        if (ValidationUtility.isEmpty(userData)) {
            throw MessageConstants.AUTHENTICATION_FAILED;
        }
        return Promise.resolve({
            token: tokenWithRole,
            success: true,
            message: "Login successful!",
            user: userData,
            logInTimeOut: 100000,
            permissions: permissionsForUser,
        });
    }

    @ServiceError("USER002", "Google Token Authentication Failed")
    async authenticateGoogleToken(data: ILoginReq) {
        const options = {
            thirdPartyApiLogService: this.thirdPartyLogService,
            apiName: "google-login",
            url: Constants.GOOGLE_AUTH_TOKENINFO_URL,
            body: "id_token=" + data.token,
            headers: { "content-type": "application/x-www-form-urlencoded" },
            correlationId: "string",
            leadId: "string",
            timeout: 120000,
        };

        const googleResBody = await this.thirdPartyUtility.post2(options);
        if (ValidationUtility.isEmpty(googleResBody)) {
            // return Promise.reject(MessageConstants.INVALID_RESPONSE);
            throw MessageConstants.INVALID_RESPONSE;
        }
        if (ValidationUtility.isEmpty(googleResBody.email)) {
            // return Promise.reject(MessageConstants.EMAIL_NOT_FOUND);
            throw MessageConstants.EMAIL_NOT_FOUND;
        }
        if (
            ValidationUtility.isEmpty(googleResBody.hd) ||
            Constants.GOOGLE_AUTH_EMAIL_DOMAINS.indexOf(googleResBody.hd) === -1
        ) {
            // return Promise.reject(MessageConstants.EMAIL_NOT_FOUND);
            throw MessageConstants.EMAIL_NOT_FOUND;
        }
        return Promise.resolve(googleResBody);
    }

    @ServiceError("USER003", "Zoho Login Failed")
    async processZohoLogin(data: IZohoLoginReq) {
        const { email } = await this.authenticateZohoCode(data.code);
        const userData = await this.usersRepository.find({ username: email });
        const conditions = {
            config_name: Constants.DB_CONFIG_KEYS.USER_DASHBOARD_PERMISSIONS_CONFIG,
        };
        const configPermissionsData: any = await this.configRepository.find(conditions);
        const ROLE_PERMISSIONS = configPermissionsData[0]?.config_value?.permissions;
        const permissionsForUser = ROLE_PERMISSIONS?.find((obj) => obj.roleKey === userData[0]?.roleKey);
        if (ValidationUtility.isEmpty(userData)) {
            throw MessageConstants.AUTHENTICATION_FAILED;
        }
        const tokenWithRole = await this.generateJWT(userData[0].username, userData[0].roleKey);
        return Promise.resolve({
            token: tokenWithRole,
            success: true,
            message: "Login successful!",
            user: userData,
            logInTimeOut: 100000,
            permissions: permissionsForUser,
        });
    }

    @ServiceError("USER004", "Zoho Code Authentication Failed")
    async authenticateZohoCode(code: string) {
        const accessToken = await this.exchangeCodeForAccessToken(code, "string");

        const { email } = await this.getUserEmail(accessToken, "string");
        const domain = email.split("@")[1] || "";
        if (Constants.GOOGLE_AUTH_EMAIL_DOMAINS.indexOf(domain) === -1) {
            return Promise.reject(MessageConstants.EMAIL_NOT_FOUND);
        }
        return Promise.resolve({ email });
    }

    @ServiceError("USER005", "Zoho Code Exchange Failed")
    private async exchangeCodeForAccessToken(code: string, correlationId: string): Promise<string> {
        const tokenBody = new URLSearchParams({
            grant_type: "authorization_code",
            code,
            client_id: this.ZOHO_CONFIGS.CLIENT_ID,
            client_secret: this.ZOHO_CONFIGS.CLIENT_SECRET,
            redirect_uri: this.ZOHO_CONFIGS.REDIRECT_URI,
            scope: this.ZOHO_CONFIGS.SCOPE,
        }).toString();

        const tokenUrl = this.ZOHO_CONFIGS.SERVICE.LOGIN_TOKEN.URL;
        const tokenOptions = {
            thirdPartyApiLogService: this.thirdPartyLogService,
            apiName: this.ZOHO_CONFIGS.SERVICE.LOGIN_TOKEN.API_NAME,
            url: tokenUrl,
            body: tokenBody,
            headers: { "content-type": "application/x-www-form-urlencoded" },
            leadId: "string",
            timeout: 120000,
        };

        const tokenRes = await this.thirdPartyUtility.post2(tokenOptions);

        if (ValidationUtility.isEmpty(tokenRes) || ValidationUtility.isEmpty(tokenRes.access_token)) {
            return Promise.reject(MessageConstants.INVALID_RESPONSE);
        }

        return tokenRes.access_token;
    }

    @ServiceError("USER006", "Zoho User Info Failed")
    private async getUserEmail(accessToken: string, correlationId: string): Promise<{ email: string }> {
        const userInfoUrl = this.ZOHO_CONFIGS.SERVICE.USER_INFO.URL;
        const options = {
            thirdPartyApiLogService: this.thirdPartyLogService,
            apiName: this.ZOHO_CONFIGS.SERVICE.USER_INFO.API_NAME,
            url: userInfoUrl,
            body: {},
            headers: { Authorization: `Bearer ${accessToken}` },
            correlationId,
            leadId: "string",
            timeout: 120000,
        };

        const zohoResBody = await this.thirdPartyUtility.get2(options);
        if (ValidationUtility.isEmpty(zohoResBody)) {
            return Promise.reject(MessageConstants.INVALID_RESPONSE);
        }

        let email: string;
        if (Array.isArray(zohoResBody.data) && zohoResBody.data.length > 0) {
            const firstAccount = zohoResBody.data[0];
            email =
                firstAccount.primaryEmailAddress ??
                firstAccount.emailAddress?.[0]?.mailId ??
                firstAccount.mailboxAddress ??
                firstAccount.incomingUserName;
        } else {
            email = zohoResBody.email ?? zohoResBody.Email;
        }

        if (ValidationUtility.isEmpty(email)) {
            return Promise.reject(MessageConstants.EMAIL_NOT_FOUND);
        }

        return { email };
    }

    @ServiceError("USER007", "JWT Generation Failed")
    private async generateJWT(userId: string, role: string) {
        const jwtPayload = {
            user: userId,
            role,
        };

        // Sign the JWT
        const token = jwt.sign(jwtPayload, process.env.SECRET_KEY);
        return token;
    }
}
