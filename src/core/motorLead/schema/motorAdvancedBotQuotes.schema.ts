import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type MotorAdvancedBotQuotesDocument = MotorAdvancedBotQuotes & Document;

/**
 * Marker collection for the advanced bot quotes consumer. A doc created within the
 * dedupe window means that lead/idv/addons request is already being (or has been)
 * fetched asynchronously, so a duplicate queued message is ignored.
 */
@Schema({ collection: "motor_advanced_bot_quotes", timestamps: true })
export class MotorAdvancedBotQuotes {
    @Prop({ index: true })
    uniq_id: string;

    @Prop({ index: true })
    cache_key: string;

    @Prop()
    status: string;

    @Prop()
    attempts: number;

    @Prop()
    quote_response_completed: boolean;

    @Prop()
    errorMsg: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    async_quotes_request: any;
}

export const MotorAdvancedBotQuotesModel = SchemaFactory.createForClass(MotorAdvancedBotQuotes);
