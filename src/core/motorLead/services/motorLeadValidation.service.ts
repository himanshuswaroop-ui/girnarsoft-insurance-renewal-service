import { Inject, Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { IMotorLeadDoc } from "../interfaces/motorLead.interface";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import { plainToClass } from "class-transformer";
import { validate } from "class-validator";
import { MotorLeadValidationDto } from "../dto/motorLeadValidation.dto";

@Injectable()
export class MotorLeadValidationService {
    constructor(@Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger) {}

    public async validateMotorLead(lead: IMotorLeadDoc): Promise<{ status: boolean; message: string }> {
        try {
            const vehicleCategory = Constants.vehicleCategoryMapping[lead.vehicle_category.toLowerCase()];
            if (ValidationUtility.isEmpty(lead.central_version_id) || ValidationUtility.isEmpty(vehicleCategory)) {
                return { status: false, message: "versionId or vehicle category must not be empty" };
            }

            // const instance = plainToClass(MotorLeadValidationDto, lead);
            // const errors = await validate(instance);

            // if (errors.length > 0) {
            //     const errorMessages = errors
            //         .map((err) => Object.values(err.constraints || {}).join(", "))
            //         .filter((msg) => !!msg);

            //     return { status: false, message: `Validation failed: ${errorMessages.join("; ")}` };
            // }

            return { status: true, message: "Motor lead validation successful" };
        } catch (err) {
            return { status: true, message: "Motor lead validation Failed" };
        }
    }
}
