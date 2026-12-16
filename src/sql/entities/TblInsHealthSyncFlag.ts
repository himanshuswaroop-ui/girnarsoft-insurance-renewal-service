import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("ticket_id", ["ticketId"], {})
@Entity("tbl_ins_health_sync_flag", { schema: "itms_staging" })
export class TblInsHealthSyncFlag {
    @PrimaryGeneratedColumn({ type: "bigint", name: "id", unsigned: true })
    id: string;

    @Column("bigint", { name: "ticket_id" })
    ticketId: string;

    @Column("tinyint", {
        name: "renewal_lead_status",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    renewalLeadStatus: boolean | null;

    @Column("text", { name: "renewal_lead_response", nullable: true })
    renewalLeadResponse: string | null;

    @Column("datetime", { name: "created_at", nullable: true })
    createdAt: Date | null;

    @Column("datetime", { name: "updated_at", nullable: true })
    updatedAt: Date | null;
}
