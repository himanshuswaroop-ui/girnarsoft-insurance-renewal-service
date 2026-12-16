import { Controller, Get } from "@nestjs/common";
import { MessageConstants } from "src/config/constants/message.constants";
import { ServiceError } from "src/decorators/service-error.decorator";
import { LifePersistencyAlertingService } from "../services/lifePersistencyAlerting.service";

@Controller("life-persistency-alerting")
export class LifePersistencyAlertingController {
    constructor(private readonly lifePersistencyAlertingService: LifePersistencyAlertingService) {}

    @Get("/send-mail")
    @ServiceError("LPIAC001", MessageConstants.LIFE_PERSISTENCY_ALERTING_SEND_MAIL_FAILED)
    async sendMail() {
        return await this.lifePersistencyAlertingService.sendMail();
    }
}
