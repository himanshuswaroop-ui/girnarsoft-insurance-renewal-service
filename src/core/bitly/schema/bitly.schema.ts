import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import mongoose, { Document } from "mongoose";
import { Constants } from "src/config/constants/constants";

export enum BitlyStatusCode {
    IN_PROCESS = Constants.BITLY_CONFIG.BITLY_STATUS_CODE.IN_PROCESS,
    UNPICKED = Constants.BITLY_CONFIG.BITLY_STATUS_CODE.UNPICKED,
    SUCCESS = Constants.BITLY_CONFIG.BITLY_STATUS_CODE.SUCCESS,
    FAILED = Constants.BITLY_CONFIG.BITLY_STATUS_CODE.FAILED,
}

export enum BitlyFailedReason {
    LEAD_NOT_FOUND_ON_ITMS = Constants.BITLY_CONFIG.BITLY_FAILED_REASON.LEAD_NOT_FOUND_ON_ITMS,
    LEAD_NOT_FOUND_ON_LMW = Constants.BITLY_CONFIG.BITLY_FAILED_REASON.LEAD_NOT_FOUND_ON_LMW,
    ADD_BITLY_FAILED_ON_ITMS = Constants.BITLY_CONFIG.BITLY_FAILED_REASON.ADD_BITLY_FAILED_ON_ITMS,
    UNEXPECTED_ERROR = Constants.BITLY_CONFIG.BITLY_FAILED_REASON.UNEXPECTED_ERROR,
    MULTIPLE_LEAD_FOUND_ON_ITMS = Constants.BITLY_CONFIG.BITLY_FAILED_REASON.MULTIPLE_LEAD_FOUND_ON_ITMS,
    POLICY_NUMBER_TICKET_ID_MISSING = Constants.BITLY_CONFIG.BITLY_FAILED_REASON.POLICY_NUMBER_TICKET_ID_MISSING,
}

// doc_id (and motor_leads.bitly_status key) for bitly links received from the insurer
// renewal notice queue. These links are pushed to LMW only, never to ITMS.
export const BITLY_INSURER_API_DOC_ID = "insurer_api";

export type BitlyDocument = BitlyLink & Document;

@Schema({ collection: "bitly_urls", timestamps: true })
export class BitlyLink {
    @Prop()
    itms_ticket_id: number;

    @Prop()
    policy_number: string;

    @Prop()
    lmw_mongo_id: string;

    @Prop()
    bitly_url: string;

    @Prop()
    lob: string;

    @Prop()
    doc_id: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    itms_response_get_details: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    itms_response_add_bitly: any;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    lmw_response_add_bitly: any;

    @Prop({ type: Number, enum: BitlyStatusCode })
    status: BitlyStatusCode;

    @Prop({ type: Number, enum: BitlyFailedReason })
    failed_reason: BitlyFailedReason;

    @Prop()
    retry: number;

    @Prop()
    source: string;

    @Prop()
    sub_source: string;

    @Prop()
    partner_name: string;

    @Prop()
    dealer_gcd_id: string;
}

export const BitlyLinkModel = SchemaFactory.createForClass(BitlyLink);
