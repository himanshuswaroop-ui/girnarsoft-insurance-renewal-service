import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { MotorLeadReportService } from "./services/motorLeadReport.service";
import { MotorLeadListDto, MotorLeadReportDto } from "./dto/motorLeadReport.dto";
import {
    MotorLeadCountDto,
    MotorLeadRepushDto,
    MotorLeadGetMaskedPypDocDto,
    MotorLeadReconDto,
} from "./dto/motorLead.dto";
import { MotorLeadService } from "./services/motorLead.service";
import { MotorLeadUlmsService } from "./services/motorLeadUlms.service";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { CustomerPolicyDetailsDto } from "./dto/customerPolicyDetails.dto";
import { B2bMotorRenewalCustomerPolicyDetailsService } from "./services/b2bMotorRenewalCustomerPolicyDetails.service";
import { B2bMotorRenewalGetOnlinePremiumService } from "./services/b2bMotorRenewalGetOnlinePremium.service";
import { B2bMotorRenewalGetOnlineLinkService } from "./services/b2bMotorRenewalGetOnlineLink.service";
import { MotorLeadReportRenewBuyService } from "./services/motorLeadReport.RenewBuy.service";
import { MotorAdvancedBotQuotesDto } from "./dto/motorAdvancedBotQuotes.dto";
import { MotorAdvancedBotQuotesService } from "./services/motorAdvancedBotQuotes.service";
import { MotorLeadReconService } from "./services/motorLeadRecon.service";

@Controller("/motorLead/v1")
export class MotorLeadController {
    constructor(
        private readonly motorLeadReportService: MotorLeadReportService,
        private readonly motorLeadReportRenewBuyService: MotorLeadReportRenewBuyService,
        private readonly motorLeadService: MotorLeadService,
        private readonly motorLeadUlmsService: MotorLeadUlmsService,
        private readonly b2bMotorRenewalCustomerPolicyDetailsService: B2bMotorRenewalCustomerPolicyDetailsService,
        private readonly b2bMotorRenewalGetOnlinePremiumService: B2bMotorRenewalGetOnlinePremiumService,
        private readonly b2bMotorRenewalGetOnlineLinkService: B2bMotorRenewalGetOnlineLinkService,
        private readonly motorAdvancedBotQuotesService: MotorAdvancedBotQuotesService,
        private readonly motorLeadReconService: MotorLeadReconService,
    ) {}

    @Get("/leads")
    async getSuccessLeads(@Query() query: MotorLeadListDto) {
        try {
            return await this.motorLeadReportService.getAllLeads(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/failed-leads")
    async getFailedLeads(@Query() query: MotorLeadReportDto) {
        try {
            return await this.motorLeadReportService.getAllFailedLeads(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/leads/stats")
    async getLeadsCounts(@Query() query: MotorLeadReportDto) {
        try {
            return await this.motorLeadReportService.getLeadCounts(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Get("/renewbuy-audit-report")
    async getRenewBuyLeadAuditReport(@Query() query: MotorLeadReportDto) {
        try {
            return await this.motorLeadReportRenewBuyService.getRenewBuyLeadAuditReport(query);
        } catch (error) {
            return Promise.reject(error);
        }
    }

    @Post("/repush")
    async repushLeads(@Body() reqBody: MotorLeadRepushDto) {
        try {
            return await this.motorLeadService.repushMotorLead(reqBody);
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/recon/detect")
    async detectMissingLeads(@Query() query: MotorLeadReconDto) {
        try {
            return await this.motorLeadReconService.detectMissingLeads(query.type);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/recon/repush")
    async repushMissingLeads(@Query() query: MotorLeadReconDto) {
        try {
            return await this.motorLeadReconService.repushMissingLeads(query.type, query.limit);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/monthlyEligibleLeadsCount")
    async fetchMontlyEligibleLeads(@Query() query: MotorLeadCountDto) {
        try {
            const response = await this.motorLeadReportService.fetchAndSaveMontlyEligibleLeadsCountFromITMS(query);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/masked-pyp-doc")
    async getMaskedPypDoc(@Query() query: MotorLeadGetMaskedPypDocDto) {
        try {
            const maskPypResponse = this.motorLeadUlmsService.getMaskedPypDoc(query.lmwMongoId);
            return maskPypResponse;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/customer-policy-details")
    async getCustomerPolicyDetails(@Query() query: CustomerPolicyDetailsDto) {
        try {
            const response = await this.b2bMotorRenewalCustomerPolicyDetailsService.getCustomerPolicyDetails(query);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/online-premium")
    async getOnlinePremium(@Query("leadId") leadId: string) {
        try {
            const response = await this.b2bMotorRenewalGetOnlinePremiumService.getOnlinePremium(leadId);
            return response;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    /**
     * Advanced bot quotes api. Called by the voicebot orchestrator, which forwards the
     * arrow-head request body as is.
     */
    @Post("/quotes")
    async getAdvancedBotQuotes(@Body() reqBody: MotorAdvancedBotQuotesDto) {
        try {
            return await this.motorAdvancedBotQuotesService.getQuotes(reqBody);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    @Get("/online-link")
    async getOnlineLink(@Query("itmsTicketId") itmsTicketId: number) {
        try {
            const response = await this.b2bMotorRenewalGetOnlineLinkService.getOnlineLink(itmsTicketId);
            return {
                status: 200,
                data: response,
            };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("MLC005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
