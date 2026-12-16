import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { Document, Mixed } from "mongoose";

export type DialerFileDocumet = DialerFile & Document;

@Schema({ collection: "dialer_files", timestamps: true })
export class DialerFile {
    @Prop()
    doc_id: string;
    @Prop()
    lob: string;
    @Prop()
    is_notified: boolean;
    @Prop({ type: mongoose.Schema.Types.Mixed })
    error: Mixed;
    @Prop()
    customer_list_id?: number;
    @Prop()
    dealer_list_id?: number;
    @Prop()
    file_name?: string;
    @Prop()
    notified_date?: string;
}

export const DialerFileModel = SchemaFactory.createForClass(DialerFile);
