import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ThirdPartyApiLogModule } from "src/common/outboundLog/thirdPartyApiLog.module";
import { Constants } from "src/config/constants/constants";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { Config, ConfigModel } from "src/core/common/schema/config.schema";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { HealthLmwApiService } from "src/core/common/services/healthLmwApi.service";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { PolicyReaderAPI } from "src/core/common/services/policyReaderAPI.service";
import { HealthLeadModule } from "src/core/healthLead/healthLead.module";
import { LifeLeadModule } from "src/core/lifeLead/lifeLead.module";
import { MotorLeadModule } from "src/core/motorLead/motorLead.module";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { PolicyDocumentSyncController } from "./policyDocumentSync.controller";
import { HealthPolicyDocumentSyncRepository } from "./repositories/lob/healthPolicyDocumentSync.repository";
import { LifePolicyDocumentSyncRepository } from "./repositories/lob/lifePolicyDocumentSync.repository";
import { MotorPolicyDocumentSyncRepository } from "./repositories/lob/motorPolicyDocumentSync.repository";
import { HealthPolicyDocumentSync, HealthPolicyDocumentSyncModel } from "./schema/lob/healthPolicyDocumentSync.schema";
import { LifePolicyDocumentSync, LifePolicyDocumentSyncModel } from "./schema/lob/lifePolicyDocumentSync.schema";
import { MotorPolicyDocumentSync, MotorPolicyDocumentSyncModel } from "./schema/lob/motorPolicyDocumentSync.schema";
import { HealthPolicyDocumentSyncService } from "./services/healthPolicyDocumentSync.service";
import { LifePolicyDocumentSyncService } from "./services/lifePolicyDocumentSync.service";
import { PolicyDocumentProcessingService } from "./services/policyDocumentProcessing.service";
import { PolicyDocumentSyncConsumerService } from "./services/policyDocumentSyncConsumer.service";
import { MotorPolicyDocumentSyncService } from "./services/motorPolicyDocumentSync.service";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                { name: MotorPolicyDocumentSync.name, useFactory: () => MotorPolicyDocumentSyncModel },
                { name: HealthPolicyDocumentSync.name, useFactory: () => HealthPolicyDocumentSyncModel },
                { name: LifePolicyDocumentSync.name, useFactory: () => LifePolicyDocumentSyncModel },
                { name: Config.name, useFactory: () => ConfigModel },
            ],
            Constants.MAIN_DB_NAME,
        ),
        ThirdPartyApiLogModule,
        MotorLeadModule,
        HealthLeadModule,
        LifeLeadModule,
    ],
    controllers: [PolicyDocumentSyncController],
    providers: [
        MotorPolicyDocumentSyncRepository,
        HealthPolicyDocumentSyncRepository,
        LifePolicyDocumentSyncRepository,
        PolicyDocumentProcessingService,
        DocumentAPIService,
        S3UtilityService,
        ThirdPartyUtility,
        ConfigRepository,
        PolicyReaderAPI,
        MotorLmwApiService,
        HealthLmwApiService,
        MotorPolicyDocumentSyncService,
        HealthPolicyDocumentSyncService,
        LifePolicyDocumentSyncService,
        PolicyDocumentSyncConsumerService,
    ],
    exports: [PolicyDocumentSyncConsumerService],
})
export class PolicyDocumentSyncModule {}
