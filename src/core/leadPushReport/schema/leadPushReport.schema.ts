import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";

export type LeadPushReportDocument = LeadPushReport & Document;

@Schema({ collection: "lead_push_report_counts", timestamps: true })
export class LeadPushReport {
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

    @Prop({ type: Number })
    cp_4w_itms_success: number;

    @Prop({ type: Number })
    cp_4w_itms_failed: number;

    @Prop({ type: Number })
    cp_4w_itms_progress: number;

    @Prop({ type: Number })
    od_4w_itms_success: number;

    @Prop({ type: Number })
    od_4w_itms_failed: number;

    @Prop({ type: Number })
    od_4w_itms_progress: number;

    @Prop({ type: Number })
    tp_4w_itms_success: number;

    @Prop({ type: Number })
    tp_4w_itms_failed: number;

    @Prop({ type: Number })
    tp_4w_itms_progress: number;

    @Prop({ type: Number })
    cp_2w_itms_success: number;

    @Prop({ type: Number })
    cp_2w_itms_failed: number;

    @Prop({ type: Number })
    cp_2w_itms_progress: number;

    @Prop({ type: Number })
    od_2w_itms_success: number;

    @Prop({ type: Number })
    od_2w_itms_failed: number;

    @Prop({ tye: Number })
    od_2w_itms_progress: number;

    @Prop({ type: Number })
    tp_2w_itms_success: number;

    @Prop({ type: Number })
    tp_2w_itms_failed: number;

    @Prop({ tye: Number })
    tp_2w_itms_progress: number;

    @Prop({ type: Number })
    cp_pcv_itms_success: number;

    @Prop({ type: Number })
    cp_pcv_itms_failed: number;

    @Prop({ type: Number })
    cp_pcv_itms_progress: number;

    @Prop({ type: Number })
    od_pcv_itms_success: number;

    @Prop({ type: Number })
    od_pcv_itms_failed: number;

    @Prop({ type: Number })
    od_pcv_itms_progress: number;

    @Prop({ type: Number })
    tp_pcv_itms_success: number;

    @Prop({ type: Number })
    tp_pcv_itms_failed: number;

    @Prop({ type: Number })
    tp_pcv_itms_progress: number;

    @Prop({ type: Number })
    cp_gcv_itms_success: number;

    @Prop({ type: Number })
    cp_gcv_itms_failed: number;

    @Prop({ type: Number })
    cp_gcv_itms_progress: number;

    @Prop({ type: Number })
    od_gcv_itms_success: number;

    @Prop({ type: Number })
    od_gcv_itms_failed: number;

    @Prop({ type: Number })
    od_gcv_itms_progress: number;

    @Prop({ type: Number })
    tp_gcv_itms_success: number;

    @Prop({ type: Number })
    tp_gcv_itms_failed: number;

    @Prop({ type: Number })
    tp_gcv_itms_progress: number;

    @Prop({ type: Number })
    cp_4w_rs_success: number;

    @Prop({ type: Number })
    cp_4w_rs_failed: number;

    @Prop({ type: Number })
    cp_4w_rs_progress: number;

    @Prop({ type: Number })
    od_4w_rs_success: number;

    @Prop({ type: Number })
    od_4w_rs_failed: number;

    @Prop({ type: Number })
    od_4w_rs_progress: number;

    @Prop({ type: Number })
    tp_4w_rs_success: number;

    @Prop({ type: Number })
    tp_4w_rs_failed: number;

    @Prop({ type: Number })
    tp_4w_rs_progress: number;

    @Prop({ type: Number })
    cp_2w_rs_success: number;

    @Prop({ type: Number })
    cp_2w_rs_failed: number;

    @Prop({ type: Number })
    cp_2w_rs_progress: number;

    @Prop({ type: Number })
    od_2w_rs_success: number;

    @Prop({ type: Number })
    od_2w_rs_failed: number;

    @Prop({ type: Number })
    od_2w_rs_progress: number;

    @Prop({ type: Number })
    tp_2w_rs_success: number;

    @Prop({ type: Number })
    tp_2w_rs_failed: number;

    @Prop({ type: Number })
    tp_2w_rs_progress: number;

    @Prop({ type: Number })
    cp_pcv_rs_success: number;

    @Prop({ type: Number })
    cp_pcv_rs_failed: number;

    @Prop({ type: Number })
    cp_pcv_rs_progress: number;

    @Prop({ type: Number })
    od_pcv_rs_success: number;

    @Prop({ type: Number })
    od_pcv_rs_failed: number;

    @Prop({ type: Number })
    od_pcv_rs_progress: number;

    @Prop({ type: Number })
    tp_pcv_rs_success: number;

    @Prop({ type: Number })
    tp_pcv_rs_failed: number;

    @Prop({ type: Number })
    tp_pcv_rs_progress: number;

    @Prop({ type: Number })
    cp_gcv_rs_success: number;

    @Prop({ type: Number })
    cp_gcv_rs_failed: number;

    @Prop({ type: Number })
    cp_gcv_rs_progress: number;

    @Prop({ type: Number })
    od_gcv_rs_success: number;

    @Prop({ type: Number })
    od_gcv_rs_failed: number;

    @Prop({ type: Number })
    od_gcv_rs_progress: number;

    @Prop({ type: Number })
    tp_gcv_rs_success: number;

    @Prop({ type: Number })
    tp_gcv_rs_failed: number;

    @Prop({ type: Number })
    tp_gcv_rs_progress: number;

    @Prop({ type: Number })
    cp_4w_lms_success: number;

    @Prop({ type: Number })
    od_4w_lms_success: number;

    @Prop({ type: Number })
    tp_4w_lms_success: number;

    @Prop({ type: Number })
    cp_2w_lms_success: number;

    @Prop({ type: Number })
    od_2w_lms_success: number;

    @Prop({ type: Number })
    tp_2w_lms_success: number;

    @Prop({ type: Number })
    cp_pcv_lms_success: number;

    @Prop({ type: Number })
    od_pcv_lms_success: number;

    @Prop({ type: Number })
    tp_pcv_lms_success: number;

    @Prop({ type: Number })
    cp_gcv_lms_success: number;

    @Prop({ type: Number })
    od_gcv_lms_success: number;

    @Prop({ type: Number })
    tp_gcv_lms_success: number;

    @Prop({ type: Number })
    health_itms_success: number;

    @Prop({ type: Number })
    health_itms_failed: number;

    @Prop({ type: Number })
    health_itms_total: number;

    @Prop({ type: Number })
    health_itms_progress: number;

    @Prop({ type: Number })
    health_rs_success: number;

    @Prop({ type: Number })
    health_rs_failed: number;

    @Prop({ type: Number })
    health_rs_total: number;

    @Prop({ type: Number })
    health_rs_progress: number;

    @Prop({ type: Number })
    health_lms_success: number;
}

export const LeadPushReportModel = SchemaFactory.createForClass(LeadPushReport);
