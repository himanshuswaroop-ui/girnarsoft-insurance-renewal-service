import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Constants } from "src/config/constants/constants";
import { TblInsLifeTickets } from "src/sql/entities/TblInsLifeTickets";
import { TblTickets } from "src/sql/entities/TblTickets";
import {
    LifePersistencyIntegration,
    LifePersistencyIntegrationModel,
} from "./schema/lifePersistencyIntegration.schema";
import { LifePersistencyIntegrationRepository } from "./repositories/lifePersistencyIntegration.repository";
import { LifePersistencyIntegrationConsumerService } from "./services/lifePersistencyIntegrationConsumer.service";
import { LifePersistencyIntegrationProcessService } from "./services/lifePersistencyIntegrationProcess.service";
import { LifePersistencyIntegrationController } from "./controllers/lifePersistencyIntegration.controller";
import { LifePersistencyReportController } from "./controllers/lifePersistencyReport.controller";
import { LifePersistencyReportService } from "./services/lifePersistencyReport.service";
import { ThirdPartyApiLogModule } from "src/common/outboundLog/thirdPartyApiLog.module";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { HealthQuoteEngineService } from "../common/services/HealthQuoteEngine.service";
import { MasterUploaderAPIService } from "../common/services/masterUploaderAPI.service";
import { LifePersistencyAlertingController } from "./controllers/lifePersistencyAlerting.controller";
import { LifePersistencyAlertingService } from "./services/lifePersistencyAlerting.service";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";

const mainDbModels = [
    {
        name: LifePersistencyIntegration.name,
        useFactory: () => LifePersistencyIntegrationModel,
    },
];

@Module({
    imports: [
        MongooseModule.forFeatureAsync([...mainDbModels], Constants.MAIN_DB_NAME),
        TypeOrmModule.forFeature([TblInsLifeTickets, TblTickets]),
        ThirdPartyApiLogModule,
    ],
    controllers: [
        LifePersistencyIntegrationController,
        LifePersistencyReportController,
        LifePersistencyAlertingController,
    ],
    providers: [
        LifePersistencyIntegrationRepository,
        LifePersistencyIntegrationConsumerService,
        LifePersistencyIntegrationProcessService,
        LifePersistencyReportService,
        ThirdPartyUtility,
        HealthQuoteEngineService,
        MasterUploaderAPIService,
        LifePersistencyAlertingService,
        CommunicationAPIService,
    ],
    exports: [LifePersistencyIntegrationRepository, LifePersistencyIntegrationConsumerService],
})
export class LifePersistencyIntegrationModule {}
