import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type PushNotificationDocument = PushNotification & Document;

@Schema({ collection: "push_notification", timestamps: true })
export class PushNotification extends Document {
    @Prop({ required: true })
    channel_iam_id: string;

    @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/ })
    date: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    renewal_daily_event_data: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    renewal_weekly_event_data: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    renewal_pending_customer_event: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    renewal_pending_motor_regno_event: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    event_triggered_names: string[];

    @Prop()
    event_triggered: boolean;
}

export const PushNotificationModel = SchemaFactory.createForClass(PushNotification);
