import { Controller, Get, Post, Query, Req, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Request } from "express";
import { VoiceBotHealthLeadService } from "../services/voiceBotHealthPremium.service";
import { GetHealthPremiumDataDto, GetMotorLeadPremiumDto, GetMotorPremiumDataDto } from "../dto/voicebot.dto";
import { VoiceBotMotorLeadService } from "../services/voiceBotMotorPremium.service";
import { VoiceBotMotorPremiumService } from "../services/voicebotMotor.service";
import { HealthPlanFeaturesService } from "../services/healthPlanFeatures.service";
import { VoiceBotCohortService } from "../services/voicebotCohort.service";
@Controller("/voicebot/v1/:productType")
export class VoiceBotController {
    constructor(
        private readonly voiceBotHealthLeadService: VoiceBotHealthLeadService,
        private readonly voicebotMotorLeadService: VoiceBotMotorLeadService,
        private readonly voicebotMotorPremiumService: VoiceBotMotorPremiumService,
        private readonly healthPlanFeaturesService: HealthPlanFeaturesService,
        private readonly voiceBotCohortService: VoiceBotCohortService,
    ) {}

    @Post("/upload")
    @UseInterceptors(FileInterceptor("file"))
    async upload(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
        try {
            const productType = req.params.productType;

            if (productType === "health") {
                const response = await this.voiceBotHealthLeadService.upload(file, req["user"]);
                return response;
            } else if (productType === "motor") {
                const response = await this.voicebotMotorPremiumService.upload(file, req["user"]);
                return response;
            } else {
                throw new Error("Invalid product type. Must be 'health' or 'motor'");
            }
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/getPremiumData")
    async getPremiumData(@Query() query: GetHealthPremiumDataDto | GetMotorPremiumDataDto, @Req() req: Request) {
        try {
            const productType = req.params.productType;

            if (productType === "health") {
                const response = await this.voiceBotHealthLeadService.getPremiumData(query as GetHealthPremiumDataDto);
                return response;
            } else if (productType === "motor") {
                const response = await this.voicebotMotorPremiumService.getPremiumData(query as GetMotorPremiumDataDto);
                return response;
            } else {
                throw new Error("Invalid product type. Must be 'health' or 'motor'");
            }
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/motor-lead-premium")
    async getMotorLeadPremium(@Query() query: GetMotorLeadPremiumDto) {
        try {
            const response = await this.voicebotMotorLeadService.getMotorLeadPremium(query);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Post("/upload-health-plan-features")
    @UseInterceptors(FileInterceptor("file"))
    async uploadHealthPlanFeatures(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
        try {
            const response = await this.healthPlanFeaturesService.uploadHealthPlanFeatures(file, req["user"]);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/health-plan-features")
    async getHealthPlanFeatures(@Query("planId") planId: string) {
        try {
            const response = await this.healthPlanFeaturesService.getHealthPlanFeatures(planId);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Post("/uploadCohort")
    @UseInterceptors(FileInterceptor("file"))
    async uploadCohort(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
        try {
            const productType = req.params.productType;
            const response = await this.voiceBotCohortService.upload(file, req["user"], productType);
            return response;
        } catch (err) {
            return Promise.reject(err);
        }
    }

    @Get("/voicebotCohortToLms")
    async voicebotCohortToLms(@Req() req: Request) {
        try {
            const productType = req.params.productType;
            if (productType === "health") {
                const response = await this.voiceBotCohortService.healthVoicebotCohort();
                return response;
            } else if (productType === "motor") {
                const response = await this.voiceBotCohortService.motorVoicebotCohort();
                return response;
            } else {
                throw new Error("Invalid product type. Must be 'health' or 'motor'");
            }
        } catch (err) {
            return Promise.reject(err);
        }
    }
}
