import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Mixed } from "mongoose";
import * as mongoose from "mongoose";

export type B2CLostRenewalDocument = B2CLostRenewal & Document;

@Schema({ collection: "b2c_lost_renewals", timestamps: true })
export class B2CLostRenewal {
    @Prop()
    itms_ticket_id: number;

    @Prop()
    registration_number?: string;

    @Prop()
    lmw_mongo_id?: string;

    @Prop()
    lob: string;

    @Prop()
    failed_reason?: string;

    @Prop()
    status: number;

    @Prop()
    pyp_end_date?: string;

    @Prop()
    make_model_name?: string;

    @Prop()
    customer_name?: string;

    @Prop()
    email?: string;

    @Prop()
    mobile?: string;

    @Prop()
    utm_campaign?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    comm_status?: Mixed;

    @Prop()
    itms_end_date?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    tracking_id?: Mixed;

    @Prop({ default: false })
    isSentToLms?: boolean;

    @Prop({ default: false })
    isCommSent?: boolean;

    @Prop({ default: 0 })
    send_to_lms?: number;

    @Prop()
    lms_lead_id?: number;
}

export const B2CLostRenewalsModel = SchemaFactory.createForClass(B2CLostRenewal);
