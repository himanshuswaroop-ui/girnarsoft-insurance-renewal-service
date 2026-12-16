import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { Document, Mixed } from "mongoose";

export type DialerCustomerDocumet = DialerCustomer & Document;

@Schema({ collection: "dialer_customer_leads", timestamps: true })
export class DialerCustomer {
    @Prop()
    itms_ticket_id?: number;
    @Prop()
    customer_list_id: number;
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
    @Prop()
    dealer_gcd_code: string;
}

export const DialerCustomerModel = SchemaFactory.createForClass(DialerCustomer);
