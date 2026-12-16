import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type HealthPlanFeaturesDocument = HealthPlanFeatures & Document;

@Schema({ collection: "health_plan_features", timestamps: true })
export class HealthPlanFeatures {
    @Prop({ required: true, index: true })
    plan_id: string;

    @Prop({ required: true })
    ncb_value: string;

    @Prop({ required: true })
    feature_list_1: string;

    @Prop({ required: true })
    feature_list_2: string;

    @Prop({ required: true })
    feature_list_3: string;

    @Prop({ required: true })
    si_upper_cap: string;

    @Prop({ required: true })
    si_calculation: string;

    @Prop()
    uploaded_by: string;

    @Prop()
    uploaded_at: Date;
}

export const HealthPlanFeaturesModel = SchemaFactory.createForClass(HealthPlanFeatures);
