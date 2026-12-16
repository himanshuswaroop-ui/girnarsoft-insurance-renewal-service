import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Date, Document, Mixed } from "mongoose";
import mongoose = require("mongoose");

export type QueueLogDocument = QueueLog & Document;

@Schema({ collection: "queue_log", timestamps: true })
export class QueueLog {
    @Prop()
    status: string;

    @Prop()
    queue_name: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    data: Mixed;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    created: Date;
}

export const QueueLogModel = SchemaFactory.createForClass(QueueLog);
