import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type MotorB2BCustomerCommunicationDocument = MotorB2BCustomerCommunication & Document;

@Schema({ collection: "motor_b2b_customer_communications", timestamps: true })
export class MotorB2BCustomerCommunication {
    @Prop({ type: String, required: true })
    _id: string; // "{outbox_id}_{channel}" Example: "31183265_T_45_WHATSAPP"

    @Prop({ type: Number, required: true })
    itms_ticket_id: number; // Motor lead ITMS ticket ID

    @Prop({ type: String, required: true })
    lmw_mongo_id: string; // Motor lead lmw_mongo_id

    @Prop({ type: String, required: true })
    registration_number: string; // Motor lead registration number

    @Prop({ type: String, required: true })
    prev_policy_number: string; // Motor lead previous policy number

    @Prop({ type: String, required: true })
    prev_policy_type: string; // Motor lead previous policy type

    @Prop({ type: String, required: true })
    vehicle_category: string; // Motor lead vehicle category

    @Prop({ type: String, required: true })
    previous_insurer_name: string; // Motor lead previous insurer name

    @Prop({ type: Number, required: true })
    remaining_days: number; // 45, 30, 15, 7, 1, or 0

    @Prop({ type: String, required: true })
    notification_type: string; // "T_45", "T_30", "T_15", "T_7", "T_1", "T_0"

    @Prop({ type: String, required: true })
    channel: string; // "WHATSAPP" or "EMAIL"

    @Prop({ type: String, required: true })
    outbox_id: string; // Reference to b2b_customer_outbox_event._id
    // Example: "31183265_T_45"

    @Prop({ type: String })
    reference_type: string; // Reference type (e.g., "motor")

    @Prop({ type: String })
    reference_id: string; // Reference ID (e.g., lmw_mongo_id)

    @Prop({ type: Number, required: true, default: 0 })
    status: number; // 0: new, 1: in_progress, 2: success, 3: failed

    @Prop({ type: String, required: true })
    template_name: string; // Template name

    @Prop({ type: Object })
    template_variables: Record<string, any>; // Template variables with actual values

    @Prop({ type: Object })
    subject_variables: Record<string, any>; // Subject variables with actual values (for email only)

    @Prop({ type: Number, default: 0 })
    retry: number; // to retry the failure ones, it should be synced with the retry of queue header

    @Prop({ type: Object, default: null })
    response: any; // API response from communication service

    @Prop({ type: String, default: null })
    error: string | null; // Error message if failed

    @Prop({ type: Date, default: null })
    sent_at: Date | null; // When communication was sent

    // created_at and updated_at are automatically handled by timestamps: true
    created_at?: Date;
    updated_at?: Date;
}

export const MotorB2BCustomerCommunicationModel = SchemaFactory.createForClass(MotorB2BCustomerCommunication);
