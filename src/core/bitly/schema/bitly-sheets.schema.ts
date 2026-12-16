import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type BitlySheetsDocument = BitlySheets & Document;

@Schema({ collection: "bitly_uploaded_sheets", timestamps: true })
export class BitlySheets {
    @Prop({ type: String, required: true })
    doc_id: string;

    @Prop({ type: String, required: true })
    uploadedBy: string;

    @Prop({ type: String, required: true })
    status: string;

    @Prop({ type: Number, required: true })
    total_records: number;

    @Prop({ type: Number })
    success_records: number;
}

export const BitlySheetsModel = SchemaFactory.createForClass(BitlySheets);
