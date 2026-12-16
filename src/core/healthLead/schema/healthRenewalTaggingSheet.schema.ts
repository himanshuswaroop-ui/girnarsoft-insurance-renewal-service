import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type HealthRenewalTaggingSheetDocument = HealthRenewalTaggingSheet & Document;

@Schema({ collection: "health_renewal_tagging_sheet", timestamps: true })
export class HealthRenewalTaggingSheet {
    @Prop({ type: String })
    sheet_name: string;

    @Prop({ type: String, index: true, unique: true })
    doc_id: string;
    @Prop({ type: String })
    uploaded_by: string;

    @Prop({ type: Boolean, default: false })
    is_report_sent: boolean;

    @Prop({ type: String })
    report_doc_id: string;

    @Prop({ type: Number })
    total_records: number;

    @Prop({ type: Number, default: 0 })
    processed_records: number;
}

export const HealthRenewalTaggingSheetModel = SchemaFactory.createForClass(HealthRenewalTaggingSheet);
