import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type HealthRenewalTaggingSheetInfoDocument = HealthRenewalTaggingSheetInfo & Document;

@Schema({ collection: "health_renewal_tagging_sheet_info", timestamps: true })
export class HealthRenewalTaggingSheetInfo {
    @Prop({ type: Number })
    new_itms_ticket_id: number;

    @Prop({ type: Number })
    previous_itms_ticket_id: number;

    @Prop({ type: String })
    sheet_name: string;

    @Prop({ type: String })
    uploaded_by: string;

    @Prop({ type: String })
    doc_id: string;

    @Prop({ type: Number, default: 0 })
    status: number;

    @Prop({ type: String })
    tagged_status: string;

    @Prop({ type: String })
    rejection_reason: string;

    @Prop({ type: Date })
    Tagged_on: Date;

    @Prop({ type: Number, default: 0 })
    retry: number;
}

export const HealthRenewalTaggingSheetInfoModel = SchemaFactory.createForClass(HealthRenewalTaggingSheetInfo);
