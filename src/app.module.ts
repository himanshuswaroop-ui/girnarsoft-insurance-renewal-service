import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { configuration, itmsDbConfig, logDbConfig, mainDbConfig } from "./config/configuration";
import { validationOptions, validationSchema } from "./config/validation";
import { RequestLogger } from "./middlewares/logger.middleware";
import { WinstonModule } from "nest-winston";
import { WinstonConfigService } from "./config/winstonLogger.config";
import { ResponseMiddleware } from "./middlewares/response.middleware";
import { APP_FILTER, APP_INTERCEPTOR } from "@nestjs/core";
import { DatabaseModule } from "./config/database/database.module";
import { HttpModule } from "@nestjs/axios";
import { Constants } from "./config/constants/constants";
import { CorrelationIdMiddleware } from "./middlewares/correlationId.middleware";
import { AppRoutes } from "./app.routes";
import { ApiLogModule } from "./common/inboundLog/apiLog.module";
import { HealthLeadModule } from "./core/healthLead/healthLead.module";
import { ConsumerModule } from "./config/consumer/consumer.module";
import { BitlyModule } from "./core/bitly/bitly.module";
import { UsersModule } from "./core/users/users.module";
import { MotorLeadModule } from "./core/motorLead/motorLead.module";
import { MotorOfflineBookingModule } from "./core/motorOfflineBooking/motorOfflineBooking.module";
import { SingleClickModule } from "./core/singleClick/singleClick.module";
import { OfflineSyncModule } from "./core/offlineSyncing/offlineSyncing.module";
import { AllExceptionsFilter } from "./filters/allException.filter";
import { DialerModule } from "./core/dialer/dialer.module";
import { PushNotificationModule } from "./core/pushNotification/pushNotification.module";
import { RenewalNoticeModule } from "./core/renewalNotice/renewalNotice.module";
import { CommunicationModule } from "./core/communication/communication.module";
import { VoiceBotModule } from "./core/voicebot/voicebot.module";
import { ReportModule } from "./core/leadPushReport/leadPushReport.module";
import { ItmsModule } from "./core/itms/itms.module";
import { UTMTrackerModule } from "./core/utmTracker/utmTracker.module";
import { ContactDetailsUpdateModule } from "./core/contactDetailsUpdate/contactDetailsUpdate.module";
import { B2CLostRenewalsModule } from "./core/b2cLostRenewals/b2cLostRenewals.module";
import { LifeInsurancePaymentReminderModule } from "./core/lifeInsurancePaymentReminder/lifeInsurancePaymentReminder.module";
import { LifePersistencyIntegrationModule } from "./core/lifePersistencyIntegration/lifePersistencyIntegration.module";
import { LifeVoiceBotModule } from "./core/lifeVoiceBot/lifeVoiceBot.module";
import { LifeLeadModule } from "./core/lifeLead/lifeLead.module";
@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            load: [configuration, mainDbConfig, logDbConfig, itmsDbConfig],
            validationSchema,
            validationOptions,
        }),
        DatabaseModule,
        WinstonModule.forRootAsync({
            useClass: WinstonConfigService,
        }),
        ApiLogModule,
        HttpModule.registerAsync({
            useFactory: () => ({
                timeout: Constants.THIRD_PARTY_API_TIMEOUT,
                maxRedirects: 5,
            }),
        }),
        AppRoutes,
        ConsumerModule,
        HealthLeadModule,
        MotorLeadModule,
        BitlyModule,
        UsersModule,
        MotorOfflineBookingModule,
        DialerModule,
        ItmsModule,
        SingleClickModule,
        OfflineSyncModule,
        PushNotificationModule,
        RenewalNoticeModule,
        CommunicationModule,
        VoiceBotModule,
        ReportModule,
        UTMTrackerModule,
        ContactDetailsUpdateModule,
        B2CLostRenewalsModule,
        LifeInsurancePaymentReminderModule,
        LifePersistencyIntegrationModule,
        LifeVoiceBotModule,
        LifeLeadModule,
    ],
    controllers: [AppController],
    providers: [
        AppService,
        {
            provide: APP_INTERCEPTOR,
            useClass: ResponseMiddleware,
        },
        {
            provide: APP_FILTER,
            useClass: AllExceptionsFilter,
        },
    ],
    exports: [],
})
export class AppModule implements NestModule {
    configure(consumer: MiddlewareConsumer) {
        consumer.apply(CorrelationIdMiddleware, RequestLogger).exclude("/serverHealth").forRoutes("/*");
    }
}
