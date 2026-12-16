import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type PushNotificationDealerDocument = PushNotificationDealer & Document;

@Schema({ collection: "push_notification_dealers", timestamps: true })
export class PushNotificationDealer extends Document {
    @Prop({ required: true })
    channel_iam_id: string;

    @Prop({})
    dealer_id: string;

    @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/ })
    date: string;

    @Prop()
    event_triggered: boolean;
}

export const PushNotificationDealerModel = SchemaFactory.createForClass(PushNotificationDealer);
