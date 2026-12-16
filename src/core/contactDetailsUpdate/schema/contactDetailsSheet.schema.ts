import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type ContactDetailsSheetDocument = ContactDetailsSheet & Document;

@Schema({ collection: "contact_details_sheets", timestamps: true })
export class ContactDetailsSheet {
    @Prop({ type: String })
    sheet_name: string;

    @Prop({ type: String })
    doc_id: string;

    @Prop()
    uploaded_by: string;

    @Prop({ type: Boolean, default: false })
    is_report_sent: boolean;

    // @Prop({type: Number, default: 0})
    // is_processed: boolean;

    @Prop({ type: Number })
    total_records: number;

    @Prop({ type: Number, default: 0 })
    processed_records: number;

    @Prop({ type: String, enum: ["motor", "health"] })
    lob: string;
}

export const ContactDetailsSheetModel = SchemaFactory.createForClass(ContactDetailsSheet);
