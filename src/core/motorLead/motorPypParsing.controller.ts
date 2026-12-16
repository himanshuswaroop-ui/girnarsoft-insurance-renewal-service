import { Body, Controller, Post } from "@nestjs/common";
import { EnqueuePypAddonParsingDto } from "./dto/pypAddonParsing.dto";
import { MotorPypParsingService } from "./services/motorPypParsing.service";

@Controller("/voicebot/v1/motor/pyp-addon-parsing")
export class MotorPypParsingController {
    constructor(private readonly motorPypParsingService: MotorPypParsingService) {}

    @Post("/enqueue")
    async enqueue(@Body() request: EnqueuePypAddonParsingDto) {
        return this.motorPypParsingService.enqueueCatchup(request);
    }
}
