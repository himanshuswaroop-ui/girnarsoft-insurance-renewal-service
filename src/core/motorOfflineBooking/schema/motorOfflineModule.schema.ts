import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { Document } from "mongoose";

export type MotorOfflineBookingDocumet = MotorOfflineBooking & Document;

@Schema({ collection: "motor_offline_request", timestamps: true })
export class MotorOfflineBooking {
    @Prop()
    itms_ticket_id?: number;
    @Prop()
    lms_id: string;
    @Prop()
    first_name: string;
    @Prop()
    last_name: string;
    @Prop()
    registration_number: string;
    @Prop()
    policy_number: string;
    @Prop()
    policy_doc: string;
    @Prop()
    status: string;
    @Prop()
    premium: string;
    @Prop()
    vehicle_type: string;
    @Prop()
    customer_mobile: string;
    @Prop()
    error: string;
    @Prop()
    stage: number;
    @Prop()
    booked_at_lms?: boolean;
    @Prop()
    picked_count?: number;
    @Prop()
    offline_create_response?: mongoose.Schema.Types.Mixed;
    @Prop()
    offline_booking_response?: mongoose.Schema.Types.Mixed;
    @Prop()
    lms_booked_response?: mongoose.Schema.Types.Mixed;
}

export const MotorOfflineLinkModel = SchemaFactory.createForClass(MotorOfflineBooking);
