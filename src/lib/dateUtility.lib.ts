import { Injectable } from "@nestjs/common";
import moment = require("moment-timezone");

@Injectable()
export class DateUtility {
    public static getDateDifference(oldDate: any, newDate: any, differenceIn: string) {
        oldDate = moment(oldDate);
        newDate = moment(newDate);
        const duration = moment.duration(newDate.diff(oldDate));
        switch (differenceIn) {
            case "milliseconds":
                return duration.asMilliseconds();
            case "seconds":
                return duration.asSeconds();
            case "minutes":
                return duration.asMinutes();
            case "hours":
                return duration.asHours();
            case "days":
                return duration.asDays();
            case "weeks":
                return duration.asWeeks();
            case "months":
                return duration.asMonths();
            case "years":
                return duration.asYears();
            default:
                return duration.asDays();
        }
    }
}
