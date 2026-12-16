import { Module, OnModuleInit } from "@nestjs/common";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogModule } from "src/common/outboundLog/thirdPartyApiLog.module";
import { QueueLogModule } from "src/common/queueLog/queueLog.module";
import { HealthLeadModule } from "src/core/healthLead/healthLead.module";
import { MotorLeadModule } from "src/core/motorLead/motorLead.module";
import { SMELeadModule } from "src/core/smeLead/smeLead.module";
import { OfflineSyncModule } from "src/core/offlineSyncing/offlineSyncing.module";
import { ConsumerFactory } from "./consumer.factory";
import { PushNotificationModule } from "src/core/pushNotification/pushNotification.module";
import { CommunicationModule } from "src/core/communication/communication.module";
import { BitlyModule } from "src/core/bitly/bitly.module";
import { ContactDetailsUpdateModule } from "src/core/contactDetailsUpdate/contactDetailsUpdate.module";
import { RenewalNoticeModule } from "src/core/renewalNotice/renewalNotice.module";
import { LifePersistencyIntegrationModule } from "src/core/lifePersistencyIntegration/lifePersistencyIntegration.module";
import { LifeVoiceBotModule } from "src/core/lifeVoiceBot/lifeVoiceBot.module";
import { LifeLeadModule } from "src/core/lifeLead/lifeLead.module";
import { PolicyDocumentSyncModule } from "src/core/policyDocumentSync/policyDocumentSync.module";

@Module({
    imports: [
        QueueLogModule,
        ThirdPartyApiLogModule,
        HealthLeadModule,
        MotorLeadModule,
        SMELeadModule,
        OfflineSyncModule,
        PushNotificationModule,
        CommunicationModule,
        BitlyModule,
        ContactDetailsUpdateModule,
        RenewalNoticeModule,
        LifePersistencyIntegrationModule,
        LifeVoiceBotModule,
        LifeLeadModule,
        PolicyDocumentSyncModule,
    ],
    controllers: [],
    providers: [ConsumerFactory, ThirdPartyApiLogModule, ThirdPartyUtility, QueueLogModule],
    exports: [ThirdPartyApiLogModule, ThirdPartyUtility, QueueLogModule],
})
export class ConsumerModule implements OnModuleInit {
    onModuleInit() {
        console.log("This is a consumer setup");
    }
}
