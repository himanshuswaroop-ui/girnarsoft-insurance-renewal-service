import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Constants } from "src/config/constants/constants";
import {
    LifeInsurancePaymentReminder,
    LifeInsurancePaymentReminderModel,
} from "./schema/lifeInsurancePaymentReminder.schema";
import { LifeInsurancePaymentReminderRepository } from "./repositories/lifeInsurancePaymentReminder.repository";
import { ReminderEligibilityCronService } from "./services/reminderEligibilityCron.service";
import { ReminderCommunicationCronService } from "./services/reminderCommunicationCron.service";
import { ReminderPtdMovementCronService } from "./services/reminderPtdMovementCron.service";
import { LifeInsurancePaymentReminderController } from "./controllers/lifeInsurancePaymentReminder.controller";
import { TblInsLifeTicketsPaymentReminder } from "src/sql/entities/TblInsLifeTicketsPaymentReminder";
import { TblInsLifeTickets } from "src/sql/entities/TblInsLifeTickets";
import { CommunicationAPIService } from "../common/services/communicationsAPI.service";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLog, ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { UTMTrackerModule } from "../utmTracker/utmTracker.module";
import { Config, ConfigModel } from "../common/schema/config.schema";
import { ConfigRepository } from "../common/repositories/config.repository";

const mainDbModels = [
    {
        name: LifeInsurancePaymentReminder.name,
        useFactory: () => LifeInsurancePaymentReminderModel,
    },
    {
        name: Config.name,
        useFactory: () => ConfigModel,
    },
];

const logDbModels = [
    {
        name: ThirdPartyApiLog.name,
        useFactory: () => ThirdPartyApiLogModel,
    },
];

@Module({
    imports: [
        MongooseModule.forFeatureAsync([...mainDbModels], Constants.MAIN_DB_NAME),
        MongooseModule.forFeatureAsync([...logDbModels], Constants.LOG_DB_NAME),
        TypeOrmModule.forFeature([TblInsLifeTicketsPaymentReminder, TblInsLifeTickets]),
        UTMTrackerModule,
    ],
    controllers: [LifeInsurancePaymentReminderController],
    providers: [
        LifeInsurancePaymentReminderRepository,
        ReminderEligibilityCronService,
        ReminderCommunicationCronService,
        ReminderPtdMovementCronService,
        CommunicationAPIService,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        ConfigRepository,
    ],
    exports: [
        LifeInsurancePaymentReminderRepository,
        ReminderEligibilityCronService,
        ReminderCommunicationCronService,
        ReminderPtdMovementCronService,
    ],
})
export class LifeInsurancePaymentReminderModule {}
