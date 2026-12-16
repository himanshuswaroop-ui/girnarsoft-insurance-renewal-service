import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("tbl_cardekho_model_make_id", ["makeId"], {})
@Index("tbl_cardekho_model_model_id", ["modelId"], {})
@Entity("tbl_cardekho_model", { schema: "itms_staging" })
export class TblCardekhoModel {
    @PrimaryGeneratedColumn({ type: "int", name: "model_id" })
    modelId: number;

    @Column("int", { name: "parent_id", nullable: true, unsigned: true })
    parentId: number | null;

    @Column("varchar", { name: "model_name", length: 255 })
    modelName: string;

    @Column("varchar", { name: "model_slug", length: 250 })
    modelSlug: string;

    @Column("int", { name: "make_id" })
    makeId: number;

    @Column("varchar", { name: "make_name", length: 255 })
    makeName: string;

    @Column("text", { name: "image_url", nullable: true })
    imageUrl: string | null;

    @Column("tinyint", { name: "status", width: 1, default: () => "'1'" })
    status: boolean;

    @Column("datetime", { name: "date_added" })
    dateAdded: Date;

    @Column("timestamp", { name: "date_updated", default: () => "CURRENT_TIMESTAMP" })
    dateUpdated: Date;
}
