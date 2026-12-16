import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import * as mongoose from "mongoose";
import { Constants } from "src/config/constants/constants";

export enum RnSheetUploadMasterStatusCode {
    IN_PROGRESS = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS,
    SUCCESS = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
    FAILURE = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE,
}

export enum RnBrokerId {
    GIBPL = Constants.BROKER_ID_MAPPING.GIBPL,
    IAND = Constants.BROKER_ID_MAPPING.IAND,
}

export enum RnBusinessType {
    MOTOR = Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor,
    HEALTH = Constants.RENEWAL_NOTICE_BUSINESS_TYPE.health,
}

export enum RnItmsFlag {
    YES = Constants.RENEWAL_NOTICE_ITMS_FLAG.YES,
    NO = Constants.RENEWAL_NOTICE_ITMS_FLAG.NO,
}

export enum RnInputFileTypes {
    EXCEL = Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.EXCEL,
    PDF = Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.PDF,
    INSURER_API = Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.INSURER_API,
}
export enum MonthList {
    JAN = "January",
    FEB = "February",
    MAR = "March",
    APR = "April",
    MAY = "May",
    JUN = "June",
    JUL = "July",
    AUG = "August",
    SEP = "September",
    OCT = "October",
    NOV = "November",
    DEC = "December",
}

export type RenewalNoticeDocument = RenewalNotice & Document;

@Schema({ collection: "renewal_notice_upload_masters", timestamps: true })
export class RenewalNotice {
    @Prop({ type: String })
    itms_ticket_id: string;

    @Prop({ type: String })
    policy_id: string;

    @Prop({ type: String })
    policy_number: string;

    @Prop({ type: String })
    sheet_policy_number: string;

    @Prop({ type: String })
    insurer_name: string;

    @Prop({ type: Number })
    insurer_id: number;

    @Prop({ type: String })
    broker_name: string;

    @Prop({ type: Number, enum: RnBusinessType })
    business_type: RnBusinessType;

    @Prop({ type: Number, enum: RnBrokerId })
    broker_id: RnBrokerId;

    @Prop({ type: String })
    registration_number: string;

    @Prop({ type: String })
    engine_number: string;

    @Prop({ type: String })
    chassis_number: string;

    @Prop({ type: Number, enum: RnItmsFlag })
    itms_flag: RnItmsFlag;

    @Prop({ type: Number, enum: RnInputFileTypes })
    file_type: RnInputFileTypes;

    @Prop({ type: Number })
    cron_code: number;

    @Prop({ type: Number, enum: RnSheetUploadMasterStatusCode })
    status: RnSheetUploadMasterStatusCode;

    @Prop({ type: Number })
    retry: number;

    @Prop({ type: String })
    s3_url: string;

    @Prop({ type: String })
    file_name: string;

    @Prop({ type: String })
    formatted_file_name: string;

    @Prop({ type: String })
    parent_file_name?: string;

    @Prop({ type: String })
    itms_status: string;

    @Prop({ type: String })
    source: string;

    @Prop({ type: String })
    sub_source: string;

    @Prop({ type: String })
    policy_start_date: string;

    @Prop({ type: String })
    policy_end_date: string;

    // @Prop({ type: String })
    // partner_name: string;

    @Prop({ type: String })
    dealer_gcd_id: string;

    @Prop({ type: String })
    visit_id: string;

    @Prop({ type: String })
    vehicle_type: string;

    @Prop({ type: String })
    vehicle_sub_type: string;

    @Prop({ type: String })
    dealer_name: string;

    @Prop({ type: String })
    middle_ware_id: string;

    @Prop({ type: Number })
    pdf_split_transaction_id?: number;

    @Prop({ type: String, enum: MonthList })
    rn_month: string;

    @Prop({ type: Number })
    rn_year: string;

    @Prop({ type: String })
    doc_id?: string;

    @Prop({ type: String })
    sheet_id?: string;

    @Prop({ type: String })
    parser_split_id?: string;

    // @Prop({ type: String })
    // splitter_error?: string;

    @Prop({ type: String })
    redundancy_reason?: string;

    // @Prop({ type: String })
    // itms_search_api_response: string;

    // @Prop({ type: String })
    // itms_tag_renewal_notice_response: string;

    // @Prop({ type: String })
    // lmw_tag_renewal_notice_response: string;

    // @Prop({ type: String })
    // parser_api_response: string;

    // @Prop({ type: String })
    // internal_error: string;

    @Prop({ type: Date })
    createdAt: Date;

    @Prop({ type: String })
    error_msg: string;

    @Prop({ type: String })
    error_code: string;

    @Prop({ type: String })
    sheet_name?: string;

    @Prop({ type: String })
    renewal_notice_doc_id?: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    rn_parsed_premium?: any;

    // bitly link received with the renewal notice from the insurer queue
    @Prop({ type: String })
    bitly_url?: string;

    // _id of the linked record in bitly_urls
    @Prop({ type: String })
    bitly_record_id?: string;
}

export const RenewalNoticeLinkModel = SchemaFactory.createForClass(RenewalNotice);
