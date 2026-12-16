import { ApiTags } from "@nestjs/swagger";
import { Controller, Get, Query } from "@nestjs/common";
import { PushNotificationService } from "./services/pushNotification.service";
import { NudgesInitQueryParam } from "./dto/pushNotification.dto";

@ApiTags("pushNotification")
@Controller("/pushNotification/v1")
export class PushNotificationController {
    constructor(private pushNotificationService: PushNotificationService) {}

    @Get("/initiate")
    async initiateNudgesProcess(@Query() queryParam: NudgesInitQueryParam) {
        try {
            return this.pushNotificationService.initiateNudgesProcess(queryParam);
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
