import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

export type BitlyCountReportDocument = BitlyCountReport & Document;

@Schema({ collection: "bitly_count_report", timestamps: true })
export class BitlyCountReport {
    @Prop({ type: String })
    year: string;

    @Prop({ type: String })
    month: string;

    @Prop({ type: String })
    product_type: string;

    @Prop({ type: Number })
    insurer_id: number;

    @Prop({ type: String })
    source: string;

    @Prop({ type: String })
    vehicle_type: string;

    @Prop({ type: String })
    policy_type: string;

    @Prop({ type: Number })
    total_rs_leads: number;

    @Prop({ type: Number })
    total_leads_with_bitly: number;

    @Prop({ type: Number })
    total_leads_without_bitly: number;

    @Prop({ type: Number })
    total_leads_without_bitly_upload: number;

    @Prop({ type: Number })
    total_leads_without_bitly_autogenrated: number;

    @Prop({ type: Number })
    bitly_upload_with_failure: number;

    @Prop({ type: Number })
    bitly_upload_with_progress: number;

    @Prop({ type: Number })
    itms_total_leads: number;
}

export const BitlyCountReportModel = SchemaFactory.createForClass(BitlyCountReport);
