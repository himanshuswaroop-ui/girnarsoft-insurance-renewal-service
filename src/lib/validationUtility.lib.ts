import { Injectable } from "@nestjs/common";
import { InvalidInputException } from "src/core/common/exceptions/invalidInputException";
import moment = require("moment-timezone");
import { MessageConstants } from "src/config/constants/message.constants";
import { IHealthLeadDoc } from "src/core/healthLead/interfaces/healthLead.interface";
import { isValidObjectId } from "mongoose";

@Injectable()
export class ValidationUtility {
    /**
     * checks if a data type is undefined or not
     * @param data
     * @returns {boolean}
     */
    public static isset(data: any): boolean {
        return typeof data !== "undefined";
    }

    /**
     * checks if a data type is undefined or not, works nested too
     * @param obj
     * @returns {boolean}
     */
    public static issetNested(...args: any[]) {
        let obj = args[0];
        args = Array.prototype.slice.call(args, 1);
        for (const i of args) {
            if (!obj || !this.isset(obj[i])) {
                return false;
            }
            obj = obj[i];
        }
        return true;
    }

    /**
     * returns true if data is '' or null or undefined
     * for object, checks if it's length is non zero or not
     * @param data {Mixed}
     * @param zeroIsNotEmpty {boolean}: pass true only if you want 0 to be considered as non-empty
     * @returns {boolean}
     */
    public static isEmpty(data: any, zeroIsNotEmpty = false): boolean {
        if (typeof data !== "object" && (data === null || data === "" || typeof data === "undefined")) {
            return true;
        } else if (data === null) {
            return true;
        } else if (typeof data === "string" && data === "0" && !zeroIsNotEmpty) {
            return true;
        } else if (typeof data.length !== "undefined") {
            if (data.length > 0) {
                return false;
            } else {
                return true;
            }
        } else {
            if (Object.keys(data).length > 0) {
                return false;
            } else if (typeof data === "number" && (data !== 0 || zeroIsNotEmpty)) {
                return false;
            } else if (data instanceof Date && Object.prototype.toString.call(data) === "[object Date]") {
                return false;
            } else {
                if (data === true) {
                    return false;
                }
                return true;
            }
        }
    }

    public static isEmail = (email: any) => {
        if (!email) {
            return false;
        }
        email = email.trim();
        const regex =
            // eslint-disable-next-line no-useless-escape
            /^(([^<>()[\]\\.,;:\s@\"]+(\.[^<>()[\]\\.,;:\s@\"]+)*)|(\".+\"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
        return regex.test(email);
    };

    public static isMobile = (mobile: any) => {
        if (!mobile) {
            return false;
        }
        const regex = /^[6-9][0-9]{9}$/;
        return regex.test(mobile);
    };

    public static validateField = (data: any, fieldName: string) => {
        if (!(fieldName in data) || !data[fieldName]) {
            return false;
        }
        return true;
    };

    public static validateDateFormat = (dateString: string) => {
        return dateString && dateString !== "NA" && moment(dateString, "YYYY-MM-DD", true).isValid();
    };

    public static getMaskedEmail = (email: string) => {
        const skipFirstChars = 1;
        const firstThreeChar: any = email.slice(0, skipFirstChars);
        const domainIndexStart: any = email.lastIndexOf("@");
        let maskedEmail: any = email.slice(skipFirstChars, domainIndexStart - 1);
        maskedEmail = maskedEmail.replace(/./g, "*");
        const domainPlusPreviousChar: any = email.slice(domainIndexStart - 1, email.length);
        return firstThreeChar.concat(maskedEmail).concat(domainPlusPreviousChar);
    };

    public static getMaskedMobile = (mobile: any) => {
        mobile = `${mobile}`;
        return mobile.replace(/\d(?=\d{5})/g, "*");
    };

    public static isPan = (value: string) => {
        if (!value) {
            return true;
        }
        value = value.trim();
        const regex = /([A-Z]){5}([0-9]){4}([A-Z]){1}$/;
        return regex.test(value.toUpperCase());
    };

    public static isAadhar = (value: string) => {
        if (!value) {
            return true;
        }
        const regex = /^(\d{12}|\d{16})$/;
        return regex.test(value);
    };

    public static trim(value: string) {
        if (value !== "" && typeof value === "string") {
            return value.trim();
        }
        return value;
    }

    public static removeNameSalution(value: string) {
        const salutation = ["Mr", "Mrs", "Ms", "M/S", "MVS"];
        const arr = value.split(" ");
        for (const salutationVal of salutation) {
            const index = arr.indexOf(salutationVal);
            if (index !== -1) {
                arr.splice(index, 1);
                break;
            }
        }
        return arr.join(" ");
    }

    public static formDateInYYYYMMDD(date: string) {
        let newDate = date
            ? moment(date, ["YYYY/MM/DD", "DD/MM/YYYY", "YYYY-MM-DD", "DD-MM-YYYY"]).format("YYYY-MM-DD")
            : "";
        if (!moment(newDate).isValid()) {
            newDate = "";
        }
        return newDate;
    }
    public static isMaskedEmail(email: string): boolean {
        if (typeof email !== "string") return false;

        // Allowed mask characters: *, X, x
        const maskChars = "[\\*Xx]";

        // Look for 3 or more consecutive mask characters
        const regex = new RegExp(`${maskChars}{3,}`);

        return regex.test(email);
    }
    /**
     * Canonicalises a vehicle registration number for comparison: uppercases and strips every
     * non-alphanumeric character, so "UP-32-JC-1723", "up 32 jc 1723" and "UP32JC1723" all
     * collapse to "UP32JC1723". Deliberately has no format regex, since a strict pattern would
     * falsely reject BH-series, defence and older number formats.
     * @returns the normalized value, or "" for null/undefined/blank/punctuation-only input
     */
    public static normalizeRegistrationNumber(value: any): string {
        return String(value ?? "")
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");
    }

    public static isValidMongoObjectId(id: string): boolean {
        if (!id || typeof id !== "string") {
            return false;
        }
        if (!isValidObjectId(id)) {
            return false;
        }

        const objectIdPattern = /^[0-9a-fA-F]{24}$/;
        return objectIdPattern.test(id);
    }
}
