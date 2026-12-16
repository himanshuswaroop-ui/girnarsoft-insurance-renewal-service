import { Injectable } from "@nestjs/common";
import { Constants } from "../config/constants/constants";
import { MotorLeadDto } from "src/core/motorLead/dto/motorLead.dto";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "./responseFormatter.lib";
@Injectable()
export class MotorLeadUtility {
    public static getCorrectNcbPercent(data: MotorLeadDto): number {
        try {
            if (!data) return 0;

            const parsedNCB = data?.parsed_prev_ncb_percent;
            const leadNCB = Number(data?.prev_ncb_percent);

            if (parsedNCB != null && Constants.VALID_NCB_PERCENTAGE.includes(parsedNCB)) {
                return parsedNCB;
            } else if (leadNCB != null && Constants.VALID_NCB_PERCENTAGE.includes(leadNCB)) {
                return leadNCB;
            }

            return 0;
        } catch (err) {
            throw ResponseFormatter.getFormattedError("MLU001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }
}
