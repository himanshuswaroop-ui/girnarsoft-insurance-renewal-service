import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("ticket_id", ["ticketId"], {})
@Index("doc_type", ["docType"], {})
@Index("is_latest", ["isLatest"], {})
@Index("is_valid", ["isValid"], {})
@Index("tbl_ins_ucd_reupload_documents_doc_type", ["docType"], {})
@Index("lebel_name", ["lebelName"], {})
@Entity("tbl_ins_ucd_reupload_documents", { schema: "itms_staging" })
export class TblInsUcdReuploadDocuments {
    @PrimaryGeneratedColumn({ type: "int", name: "id" })
    id: number;

    @Column("int", { name: "ticket_id" })
    ticketId: number;

    @Column("varchar", { name: "doc_type", nullable: true, length: 100 })
    docType: string | null;

    @Column("varchar", { name: "lebel_name", nullable: true, length: 255 })
    lebelName: string | null;

    @Column("varchar", { name: "file_name", nullable: true, length: 255 })
    fileName: string | null;

    @Column("text", { name: "file_path", nullable: true })
    filePath: string | null;

    @Column("tinyint", { name: "is_reuploaded", width: 1, default: () => "'0'" })
    isReuploaded: boolean;

    @Column("decimal", {
        name: "gps_latitude_ref",
        nullable: true,
        precision: 12,
        scale: 8,
    })
    gpsLatitudeRef: string | null;

    @Column("decimal", {
        name: "gps_longitude_ref",
        nullable: true,
        precision: 12,
        scale: 8,
    })
    gpsLongitudeRef: string | null;

    @Column("bigint", { name: "location_date_time", nullable: true })
    locationDateTime: string | null;

    @Column("tinyint", {
        name: "is_latest",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isLatest: boolean | null;

    @Column("tinyint", { name: "is_verified", nullable: true, width: 1 })
    isVerified: boolean | null;

    @Column("tinyint", {
        name: "is_valid",
        nullable: true,
        width: 1,
        default: () => "'1'",
    })
    isValid: boolean | null;

    @Column("tinyint", { name: "is_pushed", width: 1, default: () => "'0'" })
    isPushed: boolean;

    @Column("text", { name: "reasons", nullable: true })
    reasons: string | null;

    @Column("datetime", {
        name: "created",
        default: () => "CURRENT_TIMESTAMP",
    })
    created: Date;

    @Column("timestamp", { name: "modified", default: () => "CURRENT_TIMESTAMP" })
    modified: Date;

    @Column("varchar", { name: "s3_key_name", nullable: true, length: 255 })
    s3KeyName: string | null;

    @Column("varchar", { name: "inspection_video", nullable: true, length: 500 })
    inspectionVideo: string | null;

    @Column("varchar", { name: "damage_image", nullable: true, length: 255 })
    damageImage: string | null;

    @Column("text", { name: "damages", nullable: true })
    damages: string | null;

    @Column("tinyint", { name: "is_invalid_doc", nullable: true, width: 1 })
    isInvalidDoc: boolean | null;

    @Column("tinyint", {
        name: "is_endorsement_doc",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isEndorsementDoc: boolean | null;

    @Column("int", { name: "task_id", nullable: true })
    taskId: number | null;

    @Column("int", { name: "rank", nullable: true, default: () => "'0'" })
    rank: number | null;

    @Column("int", { name: "time_taken", nullable: true, default: () => "'0'" })
    timeTaken: number | null;

    @Column("text", { name: "additional_params", nullable: true })
    additionalParams: string | null;

    @Column("varchar", { name: "doc_id", nullable: true, length: 100 })
    docId: string | null;
}
