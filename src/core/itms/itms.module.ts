import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { HttpModule } from "@nestjs/axios";
import { TblTicketInsuranceUcd } from "src/sql/entities/TblTicketInsuranceUcd";
import { TblTickets } from "src/sql/entities/TblTickets";
import { TblVehicleDetailPreBooked } from "src/sql/entities/TblVehicleDetailPreBooked";
import { ItmsReportController } from "./controllers/report.controller";
import { MotorTaggingController } from "./controllers/motorTagging.controller";
import { ReportService } from "./services/report.service";
import { MotorTaggingService } from "./services/motorTagging.service";
import { TblInsHealthSyncFlag } from "src/sql/entities/TblInsHealthSyncFlag";
import { TblDealerInfo } from "src/sql/entities/TblDealerInfo";
import { TblInsHealthVisits } from "src/sql/entities/TblInsHealthVisits";
import { ConfigRepository } from "../common/repositories/config.repository";
import { MongooseModule } from "@nestjs/mongoose";
import { Config, ConfigModel } from "../common/schema/config.schema";
import {
    MotorTaggingEventReconLead,
    MotorTaggingEventReconLeadModel,
} from "./schema/motorTaggingEventReconLead.schema";
import { MotorTaggingEventReconLeadRepository } from "./repositories/motorTaggingEventReconLead.repository";
import { Constants } from "src/config/constants/constants";
import { TblState } from "src/sql/entities/TblStatus";
import { TblInsOfflineProposalData } from "src/sql/entities/TblInsOfflineProposalData";
import { TblCardekhoModel } from "src/sql/entities/TblCardekhoModel";
import { TblCardekhoVersion } from "src/sql/entities/TblCardekhoVersion";
import { TblBikedekhoVersion } from "src/sql/entities/TblBikedekhoVersion";
import { TblInsOnlineQuoteRequest } from "src/sql/entities/TblInsOnlineQuoteRequest";
import { TblInsOfflineQuoteRequest } from "src/sql/entities/TblInsOfflineQuoteRequest";
import { TblPolicyDetails } from "src/sql/entities/TblPolicyDetails";
import { TblInsUcdReuploadDocuments } from "src/sql/entities/TblInsUcdReuploadDocuments";
import { TblInsLifeTicketsPaymentReminder } from "src/sql/entities/TblInsLifeTicketsPaymentReminder";
import { TblReportEvents } from "src/sql/entities/TblReportEvents";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: Config.name,
                    useFactory: () => {
                        return ConfigModel;
                    },
                },
                {
                    name: MotorTaggingEventReconLead.name,
                    useFactory: () => {
                        return MotorTaggingEventReconLeadModel;
                    },
                },
            ],
            Constants.MAIN_DB_NAME,
        ),
        HttpModule,
        TypeOrmModule.forFeature([
            TblTicketInsuranceUcd,
            TblTickets,
            TblVehicleDetailPreBooked,
            TblInsHealthSyncFlag,
            TblDealerInfo,
            TblInsHealthVisits,
            TblState,
            TblInsOfflineProposalData,
            TblCardekhoModel,
            TblCardekhoVersion,
            TblBikedekhoVersion,
            TblInsOnlineQuoteRequest,
            TblInsOfflineQuoteRequest,
            TblPolicyDetails,
            TblInsUcdReuploadDocuments,
            TblInsLifeTicketsPaymentReminder,
            TblReportEvents,
        ]),
    ],
    controllers: [ItmsReportController, MotorTaggingController],
    providers: [ReportService, MotorTaggingService, ConfigRepository, MotorTaggingEventReconLeadRepository],
    exports: [TypeOrmModule, ReportService],
})
export class ItmsModule {}
