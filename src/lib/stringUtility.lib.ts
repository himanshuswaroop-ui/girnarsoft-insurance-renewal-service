import { Injectable } from "@nestjs/common";

@Injectable()
export class StringUtility {
    public static capitalizeFirstLetter(str: string) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    public static toTitleCase(toTransform: string) {
        return toTransform.replace(/\b([a-z])/g, function (_, initial) {
            return initial.toUpperCase();
        });
    }

    public static getName(name: string) {
        const minNameLength = 3;
        let firstName = "";
        let lastName = "";
        if (!name) return { firstName: "", lastName: "" };
        const fullName = name.trim();
        const data: { firstName: string; lastName: string } = { firstName: "", lastName: "" };
        const [firstPart, ...restParts] = fullName.split(" ");
        if (firstPart.length >= minNameLength) {
            firstName = firstPart;
            lastName = restParts.join(" ");
        } else {
            for (const part of [firstPart, ...restParts]) {
                if ((firstName + " " + part).trim().length >= minNameLength) {
                    firstName += " " + part;
                    break;
                } else {
                    firstName += " " + part;
                }
            }
            lastName = fullName.substring(firstName.length).trim();
        }
        data.firstName = firstName.trim();
        data.lastName = lastName;

        return data;
    }
}
