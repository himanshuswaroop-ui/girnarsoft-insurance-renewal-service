import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types } from "mongoose";

export type UtmTrackerDocument = UtmTracker & Document;

export enum LinkType {
    OFFLINE = "offline",
    ONLINE = "online",
}

@Schema({ collection: "utm_tracker", timestamps: true })
export class UtmTracker {
    // @Prop({ type: Types.ObjectId })
    // _id: Types.ObjectId;

    @Prop({ type: String })
    link: string;

    @Prop({ type: String })
    utm_campaign: string;

    @Prop({ type: String })
    utm_source: string;

    @Prop({ type: String })
    utm_medium: string;

    @Prop({ type: Number, default: 0 })
    total_clicks: number;

    @Prop({ type: String, default: "" })
    latest_click_at: string;

    @Prop({ type: String, default: "" })
    lead_id: string;

    @Prop({ type: Number, default: 0 })
    itms_ticket_id: number;

    @Prop({ type: String, enum: LinkType })
    link_type: LinkType;

    @Prop({ type: Map, of: String })
    custom_utm_parameters: Map<string, string>;
}

export const UtmTrackerModel = SchemaFactory.createForClass(UtmTracker);
