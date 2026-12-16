import { Body, Controller, Post } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { VoicebotMotorCustomerService } from "../service/voicebot-motor-customer-comm.service";
import {
    VoicebotMotorBitlyCommunicationDto,
    VoicebotMotorRnCommunicationDto,
} from "../dto/voicebot-motor-communication.dto";

@Controller("/voicebot-motor-communication/v1")
export class VoicebotMotorCommunicationController {
    constructor(private readonly voicebotMotorCustomerService: VoicebotMotorCustomerService) {}

    @Post("/customer-rn-communication")
    async customerRnCommunication(@Body() body: VoicebotMotorRnCommunicationDto) {
        try {
            const response = await this.voicebotMotorCustomerService.processCustomerRnCommunication(
                body.itms_ticket_id,
                body.business_type,
            );
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VMCC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Post("/customer-payment-link-communication")
    async customerPaymentLinkCommunication(@Body() body: VoicebotMotorBitlyCommunicationDto) {
        try {
            const response = await this.voicebotMotorCustomerService.processMotorCustomerPaymentLinkCommunication(body);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("VMCC002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
