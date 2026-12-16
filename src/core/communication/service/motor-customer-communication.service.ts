import { Injectable } from "@nestjs/common";
import { LeadCommunicationDto } from "../dto/communication.dto";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import moment from "moment";
import { ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { IMotorLeadDoc } from "src/core/motorLead/interfaces/motorLead.interface";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { CommonB2CCommunicationService } from "./common-b2c-communication.service";

@Injectable()
export class MotorCustomerCommunicationService {
    // This service is used for B2C communication to customers, this is for motor b2c customer and used in cron job
    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly thirdPartyApiLogService: ThirdPartyApiLogService,
        private readonly thirdPartyUtility: ThirdPartyUtility,
        private readonly commonCommunicationService: CommonB2CCommunicationService,
    ) {}

    async prepareAndPushDataToQueue(productType: string, query: LeadCommunicationDto) {
        try {
            const remainingDays: number = query?.remaining_days;

            const totalLeads: IMotorLeadDoc[] = await this.fetchLeads(remainingDays, query);

            const bookedLeads: any[] = await this.returnBookedLeads(totalLeads);

            const templates: ICommunicationConfig[] = await this.commonCommunicationService.fetchTemplates(
                productType,
                remainingDays,
            );

            const response = await this.commonCommunicationService.prepareAndPushB2CCommunication(
                templates,
                totalLeads,
                bookedLeads,
                query,
                productType,
            );

            return Promise.resolve({ status: 200, response });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("MCCS0001", MessageConstants.INTERNAL_ERROR, ""));
        }
    }

    async fetchLeads(remainingDays: number, query: LeadCommunicationDto): Promise<IMotorLeadDoc[]> {
        try {
            const pushDate = query?.push_date;
            const itmsTicketId = query?.itms_ticket_id;

            let policyEndDate;
            if (pushDate) {
                policyEndDate = moment(pushDate).add(remainingDays, "days").format("YYYY-MM-DD");
            } else {
                policyEndDate = moment().add(remainingDays, "days").format("YYYY-MM-DD");
            }

            let conditionObj;
            if (itmsTicketId) {
                conditionObj = { itms_ticket_id: itmsTicketId };
            } else {
                conditionObj = {
                    pyp_end_date: policyEndDate,
                    eligibleForLMS: true,
                };
            }

            const leads: IMotorLeadDoc[] = await this.motorLeadRepository.find(conditionObj);
            return Promise.resolve(leads);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("MCCS002", MessageConstants.INTERNAL_ERROR, err));
        }
    }

    async returnBookedLeads(leads: any[]) {
        try {
            const leadIds = leads.map((item) => item.lmw_mongo_id);

            const requestParams: ThirdPartyPostDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.MOTOR_TICKET_STATUS.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_LMW_SERVICE.SERVICE.MOTOR_TICKET_STATUS.URL,
                body: leadIds,
                leadId: null,
            };

            const bookedLeads = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(bookedLeads.data);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("MCCS003", MessageConstants.INTERNAL_ERROR, err));
        }
    }
}
