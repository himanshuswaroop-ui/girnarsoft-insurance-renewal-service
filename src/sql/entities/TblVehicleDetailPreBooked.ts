import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("tbl_vehicle_detail_pre_booked_chassis_no", ["chassisNo"], {})
@Index("tbl_vehicle_detail_pre_booked_engine_no", ["engineNo"], {})
@Index("registration_no", ["registrationNo"], {})
@Index("variant_id_type", ["variantId", "vehicleType"], {})
@Entity("tbl_vehicle_detail_pre_booked", { schema: "itms_staging" })
export class TblVehicleDetailPreBooked {
    @PrimaryGeneratedColumn({ type: "bigint", name: "id" })
    id: string;

    @Column("varchar", { name: "fuel_type", nullable: true, length: 10 })
    fuelType: string | null;

    @Column("char", { name: "customer_uuid", length: 36 })
    customerUuid: string;

    @Column("varchar", { name: "registration_no", nullable: true, length: 20 })
    registrationNo: string | null;

    @Column("tinyint", { name: "registration_type", nullable: true, width: 1 })
    registrationType: boolean | null;

    @Column("varchar", { name: "makeModelName", nullable: true, length: 255 })
    makeModelName: string | null;

    @Column("enum", {
        name: "vehicle_type",
        comment:
            "1=>Two Wheeler, 2=>4 Wheeler, 3=>Genset/Inverter, 4=>Tractor, 5=>JEL/LCV/HCV, 6=>3 Wheeler, 7=>Electric Vehicle, 8=>PCV, 9=>Goods Carrying vehicle",
        enum: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
    })
    vehicleType: "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

    @Column("varchar", { name: "vehicle_sub_type", nullable: true, length: 20 })
    vehicleSubType: string | null;

    @Column("tinyint", { name: "vehicle_sub_usage_type", nullable: true })
    vehicleSubUsageType: number | null;

    @Column("varchar", {
        name: "brkg_vehicle_sub_type",
        nullable: true,
        length: 45,
    })
    brkgVehicleSubType: string | null;

    @Column("tinyint", { name: "permit_usage_types", nullable: true })
    permitUsageTypes: number | null;

    @Column("bigint", { name: "make_id", nullable: true })
    makeId: string | null;

    @Column("bigint", { name: "model_id", nullable: true })
    modelId: string | null;

    @Column("bigint", { name: "variant_id", nullable: true })
    variantId: string | null;

    @Column("int", { name: "org_variant_id", nullable: true })
    orgVariantId: number | null;

    @Column("varchar", { name: "engine_no", nullable: true, length: 20 })
    engineNo: string | null;

    @Column("varchar", { name: "chassis_no", nullable: true, length: 22 })
    chassisNo: string | null;

    @Column("varchar", { name: "color", nullable: true, length: 15 })
    color: string | null;

    @Column("date", { name: "registration_date", nullable: true })
    registrationDate: string | null;

    @Column("varchar", { name: "registration_city", nullable: true, length: 20 })
    registrationCity: string | null;

    @Column("date", { name: "manufacturing_date", nullable: true })
    manufacturingDate: string | null;

    @Column("varchar", { name: "rto", nullable: true, length: 255 })
    rto: string | null;

    @Column("int", {
        name: "engine_capacity",
        nullable: true,
        default: () => "'0'",
    })
    engineCapacity: number | null;

    @Column("int", {
        name: "seating_capacity",
        nullable: true,
        default: () => "'0'",
    })
    seatingCapacity: number | null;

    @Column("int", { name: "gross_weight", nullable: true })
    grossWeight: number | null;

    @Column("int", { name: "updated_by" })
    updatedBy: number;

    @Column("tinyint", { name: "is_push", width: 1, default: () => "'0'" })
    isPush: boolean;

    @Column("timestamp", {
        name: "modified",
        default: () => "'0000-00-00 00:00:00'",
    })
    modified: Date;

    @Column("datetime", { name: "created" })
    created: Date;

    @Column("int", {
        name: "gibpl_insurer_id",
        nullable: true,
        default: () => "'0'",
    })
    gibplInsurerId: number | null;

    @Column("int", { name: "is_taxi", nullable: true })
    isTaxi: number | null;

    @Column("int", { name: "is_ola_uber", nullable: true })
    isOlaUber: number | null;

    @Column("int", { name: "is_lpg_gas_tanker", nullable: true })
    isLpgGasTanker: number | null;

    @Column("int", { name: "is_flat_beds", nullable: true })
    isFlatBeds: number | null;

    @Column("int", { name: "is_harvestor", nullable: true })
    isHarvestor: number | null;

    @Column("int", { name: "carrying_capacity", nullable: true })
    carryingCapacity: number | null;

    @Column("tinyint", { name: "mmv_type", nullable: true, width: 1 })
    mmvType: boolean | null;
}
