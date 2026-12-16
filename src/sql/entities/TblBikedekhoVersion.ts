import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("tbl_bikedekho_version_make_id", ["makeId"], {})
@Index("tbl_bikedekho_version_model_id", ["modelId"], {})
@Index("tbl_bikedekho_version_variant_name", ["variantName"], {})
@Entity("tbl_bikedekho_version", { schema: "itms_staging" })
export class TblBikedekhoVersion {
    @PrimaryGeneratedColumn({ type: "int", name: "variant_id", unsigned: true })
    variantId: number;

    @Column("varchar", { name: "variant_name", nullable: true, length: 255 })
    variantName: string | null;

    @Column("varchar", { name: "variant_slug", nullable: true, length: 255 })
    variantSlug: string | null;

    @Column("int", { name: "make_id", unsigned: true })
    makeId: number;

    @Column("varchar", { name: "make_name", nullable: true, length: 255 })
    makeName: string | null;

    @Column("int", { name: "model_id", unsigned: true })
    modelId: number;

    @Column("varchar", { name: "model_name", nullable: true, length: 255 })
    modelName: string | null;

    @Column("varchar", { name: "ex_showroom_price", nullable: true, length: 255 })
    exShowroomPrice: string | null;

    @Column("varchar", { name: "on_road_price", nullable: true, length: 255 })
    onRoadPrice: string | null;

    @Column("tinyint", { name: "is_scooter", nullable: true })
    isScooter: number | null;

    @Column("tinyint", { name: "status", unsigned: true, default: () => "'1'" })
    status: number;

    @Column("int", { name: "seats", nullable: true })
    seats: number | null;

    @Column("date", { name: "date_added" })
    dateAdded: string;

    @Column("timestamp", { name: "date_updated", default: () => "CURRENT_TIMESTAMP" })
    dateUpdated: Date;

    @Column("int", { name: "cc", nullable: true })
    cc: number | null;
}
