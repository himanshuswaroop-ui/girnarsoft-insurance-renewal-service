import { Body, Controller, Post } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { VoicebotHealthCustomerService } from "../service/voicebot-health-customer-comm.service";
import {
    VoicebotHealthBitlyCommunicationDto,
    VoicebotHealthRnCommunicationDto,
} from "../dto/voicebot-health-communication.dto";

@Controller("/voicebot-health-communication/v1")
export class VoicebotHealthCommunicationController {
    constructor(private readonly voicebotHealthCustomerService: VoicebotHealthCustomerService) {}

    @Post("/customer-rn-communication")
    async customerRnCommunication(@Body() body: VoicebotHealthRnCommunicationDto) {
        try {
            const response = await this.voicebotHealthCustomerService.processCustomerRnCommunication(
                body.itms_ticket_id,
                body.business_type,
            );
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VHCC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Post("/customer-payment-link-communication")
    async customerPaymentLinkCommunication(@Body() body: VoicebotHealthBitlyCommunicationDto) {
        try {
            const response = await this.voicebotHealthCustomerService.processCustomerPaymentLinkCommunication(body);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VHCC002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
