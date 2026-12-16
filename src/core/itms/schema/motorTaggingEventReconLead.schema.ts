import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type MotorTaggingEventReconLeadDocument = MotorTaggingEventReconLead & Document;

@Schema({ collection: "motor_tagging_event_recon_leads", timestamps: true })
export class MotorTaggingEventReconLead {
    @Prop({ index: true })
    ticketId: string;

    @Prop({ index: true })
    policyId: string;

    @Prop({ index: true })
    postPolicyId: string;

    @Prop()
    bookingDate: Date;

    @Prop()
    updatedTimestamp: string;

    @Prop()
    triggerUpdatedAt: Date;

    @Prop({ index: true })
    runDate: string;

    @Prop()
    createdAt: Date;
}

export const MotorTaggingEventReconLeadModel = SchemaFactory.createForClass(MotorTaggingEventReconLead);
