import { IsInt, IsOptional, IsString } from "class-validator";
import { Type } from "class-transformer";

export class ContactDetailsUpdateParamDto {
    @IsString()
    @IsOptional()
    @Type(() => String)
    lob: string;

    @IsString()
    @IsOptional()
    @Type(() => String)
    upload_source: string; //lms id or itms id
}

export class ContactDetailsUpdateDto {
    @IsInt()
    @Type(() => Number)
    status: number;
}
export class ContactDetailsUpdateProducerDto {
    @IsString()
    _id: string;

    @IsString()
    itms_id: string;

    @IsOptional()
    @IsString()
    updated_contact_number: string;

    @IsOptional()
    @IsString()
    updated_email: string;

    @IsString()
    doc_id: string;

    // @IsInt()
    // @Type(() => Number)
    // stage: number;

    @IsInt()
    @Type(() => Number)
    status: number;

    @IsOptional()
    @IsString()
    uploaded_by?: string;

    @IsOptional()
    @IsString()
    errorMsg?: string;

    @IsOptional()
    @IsString()
    upload_source?: string;

    @IsInt()
    @Type(() => Number)
    retry: number;

    @IsString()
    sheet_name: string;

    @IsString()
    lob: string;
}
