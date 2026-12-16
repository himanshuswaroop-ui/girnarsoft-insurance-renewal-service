import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity("tbl_ins_health_visit_communication", { schema: "itms_staging" })
export class TblInsHealthVisitsCommunication {
    @PrimaryGeneratedColumn({ type: "int", name: "id" })
    id: number;

    @Column("int", { name: "ticket_id", unsigned: true })
    ticketId: number;

    @Column("varchar", { name: "address", length: 255, default: () => "'NA'" })
    address: string;

    @Column("varchar", { name: "area", nullable: true, length: 100 })
    area: string | null;

    @Column("varchar", { name: "city", length: 100, default: () => "'NA'" })
    city: string;

    @Column("int", { name: "city_id", default: () => "'0'" })
    cityId: number;

    @Column("varchar", { name: "state", nullable: true, length: 50 })
    state: string | null;

    @Column("int", { name: "state_id", nullable: true })
    stateId: number | null;

    @Column("varchar", { name: "pincode", length: 10 })
    pincode: string;

    @Column("timestamp", {
        name: "created_at",
        default: () => "CURRENT_TIMESTAMP",
    })
    createdAt: Date;

    @Column("datetime", { name: "updated_at", nullable: true })
    updatedAt: Date | null;
}
