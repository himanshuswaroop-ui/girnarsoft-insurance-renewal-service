import { MiddlewareConsumer, Module, RequestMethod } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Constants } from "src/config/constants/constants";
import { DialerCustomer, DialerCustomerModel } from "./schema/dialerCustomer.schema";
import { DialerService } from "./services/dialer.service";
import { DialerCustomerRepository } from "./repositories/dialerCustomer.repository";
import { ThirdPartyApiLog } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogModel } from "src/common/outboundLog/thirdPartyApiLog.schema";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { DialerController } from "./controllers/dialer.controller";
import { DialerFile, DialerFileModel } from "./schema/dialerFile.schema";
import { DialerFileRepository } from "./repositories/dialerFile.repository";
import { DialerDealerRepository } from "./repositories/dialerDealer.repository";
import { DialerDealer, DialerDealerModel } from "./schema/dialerDealer.schema";
import { EncryptionService } from "../common/services/encryption.service";
import ItmsApiV1Service from "../common/services/itmsV1ApiService";
import ItmsPmsAPIService from "../common/services/itmsPmsAPI.service";
import DocumentAPIService from "../common/services/documentService.service";

const mainDbModels = [
    {
        name: DialerCustomer.name,
        useFactory: () => DialerCustomerModel,
    },
    {
        name: DialerDealer.name,
        useFactory: () => DialerDealerModel,
    },
    {
        name: DialerFile.name,
        useFactory: () => DialerFileModel,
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
    ],
    controllers: [DialerController],
    providers: [
        DialerService,
        DialerCustomerRepository,
        DialerDealerRepository,
        DialerFileRepository,
        ThirdPartyApiLogService,
        ThirdPartyUtility,
        EncryptionService,
        ItmsApiV1Service,
        ItmsPmsAPIService,
        DocumentAPIService,
    ],
    exports: [],
})
export class DialerModule {}
