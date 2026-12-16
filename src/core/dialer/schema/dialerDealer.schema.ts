import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { Document, Mixed } from "mongoose";

export type DialerDealerDocumet = DialerDealer & Document;

@Schema({ collection: "dialer_dealer_leads", timestamps: true })
export class DialerDealer {
    @Prop()
    dealer_id?: number;
    @Prop()
    gcd_code?: string;
    @Prop()
    lob: string;
    @Prop()
    first_name: string;
    @Prop()
    last_name: string;
    @Prop()
    status: string;
    @Prop()
    source: string;
    @Prop()
    email: string;
    @Prop()
    phone_number: string;
    @Prop({ type: mongoose.Schema.Types.Mixed })
    error: Mixed;
    @Prop()
    stage: number;
    @Prop()
    dealer_list_id?: number;
    @Prop()
    file_doc_id?: string;
}

export const DialerDealerModel = SchemaFactory.createForClass(DialerDealer);
