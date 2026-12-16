import { Body, Controller, Get, Param, Post, Query, Redirect, Res } from "@nestjs/common";
import {
    CommunicationsReportsDto,
    LeadCommunicationDto,
    LeadCommunicationParamsDto,
    PartnerCommunicationTrackDto,
    PartnerCommunicationTrackQueryDto,
    RenewalChatbotAdvisorConnectDto,
    B2BCustomerCommunicationDto,
    ProcessB2BOutboxEventsDto,
} from "../dto/communication.dto";
import { MotorCustomerCommunicationService } from "../service/motor-customer-communication.service";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { HealthCustomerCommunicationService } from "../service/health-customer-communication.service";
import { CommunicationReportsService } from "../service/communication-reports.service";
import { PartnerCommunicationService } from "../service/partner-communication.service";
import {
    InitPartnerDataQueryDto,
    PartnerBaseCommReqDto,
    PaymentLinkPartnerMailReqDto,
    PrepPartnerDataQueryDto,
    RenewalPartnerMailReqDto,
    SendPartnerDataQueryDto,
} from "../dto/partner-communication.dto";
import { Response } from "express";
import { ChatbotAdvisorConnectService } from "../service/chatbot-advisor-connect.service";
import { PartnerVoicebotCommunicationService } from "../service/partner-voicebot-communication.service";
import { CustomerCommunicationService } from "../service/customer-communication.service";
import { CustomerRnBitlyReqDto } from "../dto/customer-communication.dto";
import { PartnerHealthCommunicationService } from "../service/partner-health-communication.service";
import { CustomerHealthCommunicationService } from "../service/customer-health-communication.service";
import { SmeCustomerCommunicationService } from "../service/sme-customer-communication.service";
import { MotorB2BCustomerOutboxEventService } from "../service/motor.b2b.customer.outbox.event.service";

@Controller("/communication/v1/:productType")
export class CommunicationController {
    constructor(
        private readonly motorCustomerCommunicationService: MotorCustomerCommunicationService,
        private readonly healthCustomerCommunicationService: HealthCustomerCommunicationService,
        private readonly communicationReportsService: CommunicationReportsService,
        private readonly partnerCommunicationService: PartnerCommunicationService,
        private readonly chatbotAdvisorConnectService: ChatbotAdvisorConnectService,
        private readonly partnerVoicebotCommunicationService: PartnerVoicebotCommunicationService,
        private readonly customerCommunicationService: CustomerCommunicationService,
        private readonly partnerHealthCommunicationService: PartnerHealthCommunicationService,
        private readonly customerHealthCommunicationService: CustomerHealthCommunicationService,
        private readonly smeCustomerCommunicationService: SmeCustomerCommunicationService,
        private readonly motorB2BCustomerOutboxEventService: MotorB2BCustomerOutboxEventService,
    ) {}

    @Get("/send-in-bulk")
    async sendNotification(@Param() params: LeadCommunicationParamsDto, @Query() query: LeadCommunicationDto) {
        try {
            let response: any;

            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.motorCustomerCommunicationService.prepareAndPushDataToQueue(
                    params.productType,
                    query,
                );
                return response;
            }
            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                response = await this.healthCustomerCommunicationService.prepareAndPushDataToQueue(
                    params.productType,
                    query,
                );
                return response;
            }
            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.sme) {
                response = await this.smeCustomerCommunicationService.prepareAndPushDataToQueue(
                    params.productType,
                    query,
                );
                return response;
            }

            return Promise.reject({ status: 200, response: "No Communication triggered" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CC001", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    @Get("/fetch-count")
    async fetchReportsCount(@Query() query: CommunicationsReportsDto, @Param() param: LeadCommunicationParamsDto) {
        try {
            if (query.frequency) {
                // data dump required for specific notification type
                const dataDumpRes = await this.communicationReportsService.fetchDataDump(query, param);
                return Promise.resolve(dataDumpRes);
            }

            const countRes = await this.communicationReportsService.fetchCount(query, param);
            return Promise.resolve(countRes);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/failure-dump")
    async downloadDumpData(
        @Query() query: CommunicationsReportsDto,
        @Param() params: LeadCommunicationParamsDto,
        @Res() res: Response,
    ) {
        try {
            const response = await this.communicationReportsService.downloadFailureDump(query, params);

            res.set({
                "Content-Disposition": 'attachment; filename="Failure_Dump.xlsx"',
                "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            });

            res.send(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/init-partner-data")
    async initPartnerData(@Param() param: LeadCommunicationParamsDto, @Query() query: InitPartnerDataQueryDto) {
        try {
            const response = await this.partnerCommunicationService.initPartnerData(param, query);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/prepare-dealer-communication-data")
    async prepareDealerCommData(@Param() params: LeadCommunicationParamsDto, @Query() query: PrepPartnerDataQueryDto) {
        try {
            const response = await this.partnerCommunicationService.prepareDealerCommData(params, query);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/send-partner-communication-event")
    async sendPartnerCommunicationEvent(
        @Param() params: LeadCommunicationParamsDto,
        @Query() query: SendPartnerDataQueryDto,
    ) {
        try {
            const response = await this.partnerCommunicationService.sendPartnerCommunicationEvent(params, query);
            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/partner-track-comm/:id")
    @Redirect(Constants.POS_RENEWAL_URL, 301)
    async trackCommunication(
        @Param() params: PartnerCommunicationTrackDto,
        @Query() query: PartnerCommunicationTrackQueryDto,
    ) {
        try {
            const trackResponse = await this.partnerCommunicationService.trackCommuncation(params, query);
            return { url: trackResponse?.url };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/chatbot/notify-advisor")
    async notifyAdvisor(@Query() query: RenewalChatbotAdvisorConnectDto) {
        try {
            const response = await this.chatbotAdvisorConnectService.notifyAdvisor(query);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Post("/partner-base-communication")
    async sendPartnerRenewalBaseCommunication(
        @Param() params: LeadCommunicationParamsDto,
        @Body() body: PartnerBaseCommReqDto,
    ) {
        try {
            console.log(" CommunicationController ~ sendPartnerRenewalBaseCommunication ~ body:", body);
            let response: any;

            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.partnerCommunicationService.sendPartnerRenewalBaseCommunication(
                    params.productType,
                    body,
                );
            } else if (params.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                response = await this.partnerHealthCommunicationService.sendPartnerHealthRenewalBaseCommunication(
                    params.productType,
                    body,
                );
            } else {
                throw ResponseFormatter.getFormattedError(
                    "CC010",
                    "Unsupported product type",
                    `Product type: ${params.productType}`,
                );
            }

            console.log(" CommunicationController ~ sendPartnerRenewalBaseCommunication ~ response:", response);
            return Promise.resolve(response);
        } catch (err) {
            console.log(" CommunicationController ~ sendPartnerRenewalBaseCommunication ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("partner-specific-renewal-notice")
    async getPartnerRenewalNotice(@Query() query: RenewalPartnerMailReqDto) {
        try {
            const partnerRnMailResponse = await this.partnerVoicebotCommunicationService.getPartnerRenewalNotice(query);
            return partnerRnMailResponse;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("partner-specific-renewal-payment-link")
    async sendPartnerRenewalPaymentLinks(@Query() query: PaymentLinkPartnerMailReqDto) {
        try {
            const partnerRnMailResponse = await this.partnerVoicebotCommunicationService.sendPartnerRenewalPaymentLinks(
                query,
            );
            return partnerRnMailResponse;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Post("/customer-direct-communication")
    async sendCustomerRnOrBitly(@Param() params: LeadCommunicationParamsDto, @Body() body: CustomerRnBitlyReqDto) {
        try {
            let response: any;
            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.customerCommunicationService.sendCustomerRnOrBitly(params.productType, body);
            } else if (params.productType === Constants.PRODUCT_TYPE_MAPPING.health) {
                response = await this.customerHealthCommunicationService.sendCustomerRnOrBitly(
                    params.productType,
                    body,
                );
            }

            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CC009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    // Create outbox events for B2B customers
    @Get("/b2b-customer-communication")
    async b2bCustomerCommunication(
        @Param() params: LeadCommunicationParamsDto,
        @Query() query: B2BCustomerCommunicationDto,
    ) {
        try {
            let response: any;

            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                response = await this.motorB2BCustomerOutboxEventService.createOutboxEvents(query);
                return response;
            }

            return Promise.reject({ status: 200, response: "No Communication triggered" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CC010", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    // Process outbox events for B2B customers
    @Get("/b2b-customer-communication/process-outbox-events")
    async processB2BCustomerOutboxEvents(
        @Param() params: LeadCommunicationParamsDto,
        @Query() query: ProcessB2BOutboxEventsDto,
    ) {
        try {
            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                // Pass limit from query params if provided, otherwise service will use constant
                const response = await this.motorB2BCustomerOutboxEventService.processAndPublishOutboxEvents(
                    query.outbox_event_id,
                    query.limit,
                );
                return response;
            }

            return Promise.reject({ status: 200, response: "No Communication triggered" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CC011", MessageConstants.INTERNAL_ERROR, err));
        }
    }
}
