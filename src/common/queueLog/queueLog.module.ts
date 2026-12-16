import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { QueueLog, QueueLogModel } from "./queueLog.schema";
import { QueueLogService } from "./queueLog.service";
import { Constants } from "../../config/constants/constants";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: QueueLog.name,
                    useFactory: () => {
                        return QueueLogModel;
                    },
                },
            ],
            Constants.LOG_DB_NAME,
        ),
    ],
    controllers: [],
    providers: [QueueLogService],
    exports: [QueueLogService],
})
export class QueueLogModule {}
