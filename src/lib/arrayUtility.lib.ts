import { Injectable } from "@nestjs/common";

@Injectable()
export class ArrayUtility {
    public static getArrayCopy(array: any) {
        return JSON.parse(JSON.stringify(array));
    }

    public static isInArray = (value: any, array: any) => {
        if (!isNaN(value) && typeof value !== "boolean" && value !== null && value !== "") {
            value = Number(value);
        }
        return array.indexOf(value) >= 0;
    };

    public static getNestedValueFromObject(obj: any, path: string): any {
        return path.split(".").reduce((acc, key) => acc && acc[key], obj);
    }
}
