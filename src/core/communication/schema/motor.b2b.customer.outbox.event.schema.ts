import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type MotorB2BCustomerOutboxEventDocument = MotorB2BCustomerOutboxEvent & Document;

@Schema({ collection: "motor_b2b_customer_outbox_events", timestamps: true })
export class MotorB2BCustomerOutboxEvent {
    @Prop({ type: String, required: true })
    _id: string; // "{motor_leads_mongo_id}_T_{notification_type}" Example: "31183265_T_45"

    @Prop({ type: Number, required: true })
    itms_ticket_id: number; // Motor lead ITMS ticket ID

    @Prop({ type: String })
    lmw_mongo_id: string; // Motor lead lmw_mongo_id

    @Prop({ type: String })
    registration_number: string; // Motor lead registration number

    @Prop({ type: String })
    prev_policy_number: string; // Motor lead previous policy number

    @Prop({ type: String })
    prev_policy_type: string; // Motor lead previous policy type

    @Prop({ type: String })
    vehicle_category: string; // Motor lead vehicle category

    @Prop({ type: String })
    previous_insurer_name: string; // Motor lead previous insurer name

    @Prop({ type: String, required: true })
    notification_type: string; // "T_45", "T_30", "T_15", "T_7", "T_1", "T_0"

    @Prop({ type: Number, required: true })
    remaining_days: number; // 45, 30, 15, 7, 1, or 0

    @Prop({
        type: {
            itms_ticket_id: { type: Number, required: true },
            remaining_days: { type: Number, required: true },
            mobile: { type: String, required: true }, // Decrypted mobile number
            email: { type: String, required: true }, // Decrypted email
            customer_name: { type: String, required: true },
        },
        required: true,
    })
    payload: {
        itms_ticket_id: number;
        remaining_days: number;
        mobile: string;
        email: string;
        customer_name: string;
    };

    @Prop({ type: Number, required: true, default: 0 })
    status: number; // 0: new, 1: in_progress, 2: success, 3: failed

    @Prop({ type: String, default: null })
    whatsapp_status: string | null; // "SUCCESS" or "FAILED" or null

    @Prop({ type: String, default: null })
    email_status: string | null; // "SUCCESS" or "FAILED" or null

    @Prop({ type: String, default: null })
    policy_status: string | null; // "BOOKED" or null

    @Prop({ type: String })
    whatsapp_template_name: string; // Template name for WhatsApp channel

    @Prop({ type: Object })
    whatsapp_template_variables: Record<string, any>; // Template variables with actual values for WhatsApp

    @Prop({ type: String })
    email_template_name: string; // Template name for Email channel

    @Prop({ type: Object })
    email_template_variables: Record<string, any>; // Template variables with actual values for Email

    @Prop({ type: Object })
    email_subject_variables: Record<string, any>; // Subject variables with actual values for Email

    @Prop({ type: Number, default: 0 })
    retry_count: number; // Number of publish retries attempted

    @Prop({ type: Number, default: 5 })
    max_retries: number; // Maximum retries allowed (default: 5)

    @Prop({ type: String, default: null })
    publish_error: string | null; // Error message if publish failed

    @Prop({ type: Date, default: null })
    last_publish_attempt_at: Date | null; // Last publish attempt timestamp

    // created_at and updated_at are automatically handled by timestamps: true
    created_at?: Date;
    updated_at?: Date;
}

export const MotorB2BCustomerOutboxEventModel = SchemaFactory.createForClass(MotorB2BCustomerOutboxEvent);
