import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ApiLog, ApiLogModel } from "./apiLog.schema";
import { ApiLogService } from "./apiLog.service";
import { Constants } from "../../config/constants/constants";

@Module({
    imports: [
        MongooseModule.forFeatureAsync(
            [
                {
                    name: ApiLog.name,
                    useFactory: () => {
                        return ApiLogModel;
                    },
                },
            ],
            Constants.LOG_DB_NAME,
        ),
    ],
    controllers: [],
    providers: [ApiLogService],
    exports: [ApiLogService],
})
export class ApiLogModule {}
