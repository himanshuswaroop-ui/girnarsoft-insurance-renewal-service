import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("ticket_id", ["ticketId"], {})
@Entity("tbl_ins_life_tickets_payment_reminder", { schema: "itms_staging" })
export class TblInsLifeTicketsPaymentReminder {
    @PrimaryGeneratedColumn({ type: "int", name: "id", unsigned: true })
    id: number;

    @Column("int", { name: "ticket_id", unsigned: true })
    ticketId: number;

    @Column("varchar", { name: "premium_frequency", nullable: true, length: 20 })
    premiumFrequency: string | null;

    @Column("date", { name: "default_payment_date", nullable: true })
    defaultPaymentDate: Date | null;

    @Column("date", { name: "transaction_date", nullable: true })
    transactionDate: Date | null;

    @Column("float", { name: "collected_amount", nullable: true, precision: 12 })
    collectedAmount: number | null;

    @Column("int", { name: "payment_year" })
    paymentYear: number;

    @Column("tinyint", { name: "payment_done", nullable: true, width: 1 })
    paymentDone: boolean | null;

    @Column("int", { name: "updated_by", nullable: true })
    updatedBy: number | null;

    @Column("timestamp", {
        name: "created_at",
        default: () => "CURRENT_TIMESTAMP",
    })
    createdAt: Date;

    @Column("datetime", { name: "updated_at", nullable: true })
    updatedAt: Date | null;

    @Column("datetime", { name: "payment_till_date", nullable: true })
    paymentTillDate: Date | null;

    @Column("int", { name: "payments_missed", nullable: true })
    paymentsMissed: number | null;

    @Column("varchar", { name: "suspense_amount", nullable: true, length: 100 })
    suspenseAmount: string | null;

    @Column("tinyint", {
        name: "voicebot_sync_status",
        width: 1,
        default: () => "'0'",
    })
    voicebotSyncStatus: number;
}
