import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyApiLog } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { createTokenMiddleware } from "src/middlewares/authorize.middleware";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { ContactDetailsUpdate, ContactDetailsUpdateModel } from "./schema/contactDetailsUpdate.schema";
import { ContactDetailsUpdateController } from "./contactDetailsUpdate.controller";
import { ContactDetailsUpdateService } from "./services/contactDetailsUpdate.service";
import { ContactDetailsUpdateRepository } from "./repositories/contactDetailsUpdate.repository";
import { ConfigRepository } from "../common/repositories/config.repository";
import { ContactUpdateConsumerService } from "./services/contactDetailsUpdateConsumer.service";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import { QueueLogService } from "src/common/queueLog/queueLog.service";
import { QueueLogModule } from "src/common/queueLog/queueLog.module";
import { EncryptionService } from "../common/services/encryption.service";
import { MotorLeadRepository } from "../motorLead/repositories/motorLead.repository";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { MotorLead, MotorLeadModel } from "../motorLead/schema/motorLead.schema";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";
import { CommunicationConfigRepository } from "../common/repositories/communicationConfig.repository";
import DocumentAPIService from "../common/services/documentService.service";
import { CommunicationConfig, CommunicationConfigModel } from "../common/schema/communicationConfig.schema";
import ItmsApiV1Service from "../common/services/itmsV1ApiService";
import { MotorLmwApiService } from "../common/services/motorLmwApi.service";
import MotorLmsApiService from "../common/services/motorLmsApi.service";
import { ContactDetailsSheet, ContactDetailsSheetModel } from "./schema/contactDetailsSheet.schema";
import { ContactDetailsSheetRepository } from "./repositories/contactDetailsSheet.repository";
import ItmsPmsAPIService from "../common/services/itmsPmsAPI.service";
import DialerAPIService from "../common/services/dialerAPI.service";
import { UlmsService } from "../common/services/ulms.service";
const mainDbModels = [
    {
        name: ContactDetailsUpdate.name,
        useFactory: () => ContactDetailsUpdateModel,
    },
    {
        name: Config.name,
        useFactory: () => ConfigModel,
    },
    {
        name: CommunicationConfig.name,
        useFactory: () => CommunicationConfigModel,
    },
    {
        name: MotorLead.name,
        useFactory: () => {
            return MotorLeadModel;
        },
    },
    {
        name: ContactDetailsSheet.name,
        useFactory: () => ContactDetailsSheetModel,
    },
];

const logDbModels = [
    {
        name: ThirdPartyApiLog.name,
        useFactory: () => ConfigModel,
    },
];
@Module({
    imports: [
        MongooseModule.forFeatureAsync([...mainDbModels], Constants.MAIN_DB_NAME),
        MongooseModule.forFeatureAsync([...logDbModels], Constants.LOG_DB_NAME),
        QueueLogModule,
    ],
    controllers: [ContactDetailsUpdateController],
    providers: [
        ContactDetailsUpdateService,
        ContactDetailsUpdateRepository,
        ConfigRepository,
        ContactUpdateConsumerService,
        EncryptionService,
        MotorLeadRepository,
        ThirdPartyUtility,
        ThirdPartyApiLogService,
        CommunicationAPIService,
        CommunicationConfigRepository,
        DocumentAPIService,
        ItmsApiV1Service,
        MotorLmwApiService,
        MotorLmsApiService,
        ContactDetailsSheetRepository,
        ItmsPmsAPIService,
        DialerAPIService,
        UlmsService,
        {
            provide: RabbitMqClient,
            useFactory: async (queueLogService: QueueLogService) => {
                return RabbitMqClient.initialize(queueLogService);
            },
            inject: [QueueLogService],
        },
    ],
    exports: [ContactUpdateConsumerService, ContactDetailsUpdateService],
})
export class ContactDetailsUpdateModule {}
