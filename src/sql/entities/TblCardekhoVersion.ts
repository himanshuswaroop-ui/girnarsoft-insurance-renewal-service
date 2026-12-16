import { Column, Entity, Index } from "typeorm";

@Index("tbl_cardekho_version_make_id", ["makeId"], {})
@Index("tbl_cardekho_version_model_id", ["modelId"], {})
@Entity("tbl_cardekho_version", { schema: "itms_staging" })
export class TblCardekhoVersion {
    @Column("int", { primary: true, name: "version_id" })
    versionId: number;

    @Column("int", { name: "make_id" })
    makeId: number;

    @Column("int", { name: "model_id" })
    modelId: number;

    @Column("varchar", { name: "fuel_name", nullable: true, length: 50 })
    fuelName: string | null;

    @Column("varchar", { name: "transmission_type", nullable: true, length: 50 })
    transmissionType: string | null;

    @Column("varchar", { name: "make_name", length: 100 })
    makeName: string;

    @Column("varchar", { name: "model_name", length: 100 })
    modelName: string;

    @Column("text", { name: "model_image_url", nullable: true })
    modelImageUrl: string | null;

    @Column("varchar", { name: "varient_name", length: 100 })
    varientName: string;

    @Column("varchar", { name: "varient_slug", nullable: true, length: 250 })
    varientSlug: string | null;

    @Column("int", { name: "display_car_variant_id" })
    displayCarVariantId: number;

    @Column("tinyint", { name: "status", width: 1, default: () => "'1'" })
    status: boolean;

    @Column("int", { name: "seats", nullable: true })
    seats: number | null;

    @Column("int", { name: "cc", nullable: true })
    cc: number | null;
}
