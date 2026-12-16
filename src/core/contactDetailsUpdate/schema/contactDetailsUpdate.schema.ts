import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";

export type ContactDetailsUpdateDocument = ContactDetailsUpdate & Document;

@Schema({ collection: "contact_details_update_info", timestamps: true })
export class ContactDetailsUpdate {
    @Prop()
    itms_id: string;

    @Prop()
    lms_id?: number; // b2c lms lead id

    @Prop()
    exp_date: string;

    @Prop()
    previous_contact_number: string;

    @Prop()
    previous_email: string;

    @Prop()
    updated_contact_number: string;

    @Prop()
    updated_email: string;

    @Prop()
    update_contact_status: boolean;

    @Prop()
    update_email_status: boolean;

    @Prop()
    doc_id: string;

    @Prop()
    stage: number;

    @Prop()
    status: number; //-1 0 1

    @Prop()
    uploaded_by: string;

    @Prop()
    errorMsg: string;

    @Prop()
    upload_source: string;

    @Prop()
    retry: number;

    @Prop()
    encryptedMobile: string;

    @Prop()
    encryptedEmail: string;

    @Prop()
    motor_lead_id: string;

    @Prop()
    lmw_mongo_id: string;

    @Prop()
    sheet_name: string;

    @Prop()
    lob: string;

    @Prop()
    lead_source: string; // b2b, b2c

    @Prop()
    ulms_lead_id: number; // b2b ulms lead id

    @Prop()
    masked_mobile: string;

    @Prop()
    masked_email: string;

    @Prop()
    dialer_status: string;
}

export const ContactDetailsUpdateModel = SchemaFactory.createForClass(ContactDetailsUpdate);
