import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";
import { Constants } from "src/config/constants/constants";

export enum RnSheetUploaderStatusCode {
    NEW = Constants.RENEWAL_NOTICE_SHEET_STATUS.NEW,
    SUCCESS = Constants.RENEWAL_NOTICE_SHEET_STATUS.SUCCESS,
    FAILED = Constants.RENEWAL_NOTICE_SHEET_STATUS.FAILURE,
    IN_PROGRESS = Constants.RENEWAL_NOTICE_SHEET_STATUS.IN_PROGRESS,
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

export type RenewalNoticeSheetDocument = RenewalNoticeSheet & Document;

@Schema({ collection: "renewal_notice_sheet_uploader", timestamps: true })
export class RenewalNoticeSheet {
    @Prop()
    policy_number: string;
    @Prop()
    engine_number: string;
    @Prop()
    chassis_number: string;
    @Prop({ type: Number, enum: RnBusinessType })
    business_type: RnBusinessType;
    @Prop()
    registration_number: string;
    @Prop()
    insurer_rn_link: string;
    @Prop({ type: Number, enum: RnSheetUploaderStatusCode })
    status: RnSheetUploaderStatusCode;
    @Prop({ type: Number, enum: RnItmsFlag })
    itms_flag: RnItmsFlag;
    @Prop()
    broker_name: string;
    @Prop({ type: Number, enum: RnBrokerId })
    broker_id: RnBrokerId;
    @Prop()
    insurer_name: string;
    @Prop()
    insurer_id: number;
    @Prop({ type: Number, enum: RnInputFileTypes })
    file_type: RnInputFileTypes;
    @Prop({ type: String, enum: MonthList })
    rn_month: string;
    @Prop({ type: Number })
    rn_year: string;
    @Prop()
    doc_id?: string;
    @Prop({ type: String })
    sheet_name: string;
    @Prop({ type: String })
    error_message?: string;
    @Prop({ type: Number, default: 0 })
    retry?: number;
    @Prop({ type: Number })
    total_files_in_sheet?: number;
    @Prop({ type: String })
    error_code?: string;
}

export const RenewalNoticeSheetLinkModel = SchemaFactory.createForClass(RenewalNoticeSheet);
