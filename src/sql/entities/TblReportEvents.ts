import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("ticket_id", ["ticketId", "createdAt"], { unique: true })
@Entity("tbl_report_events", { schema: "itms_staging" })
export class TblReportEvents {
    @PrimaryGeneratedColumn({ type: "int", name: "id" })
    id: number;

    @Column("bigint", { name: "ticket_id" })
    ticketId: string;

    @Column("datetime", {
        name: "created_at",
        nullable: true,
        default: () => "CURRENT_TIMESTAMP",
    })
    createdAt: Date | null;
}
