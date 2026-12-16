import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("tbl_ticket_flags_Pid", ["policyId"], {})
@Index("used_car_flag", ["isDataPushedToUsedCar"], {})
@Entity("tbl_ticket_flags", { schema: "itms_staging" })
export class TblTicketFlags {
    @PrimaryGeneratedColumn({ type: "int", name: "id" })
    id: number;

    @Column("int", { name: "policy_id", nullable: true })
    policyId: number | null;

    @Column("tinyint", { name: "is_zip_pushed", nullable: true, width: 1 })
    isZipPushed: boolean | null;

    @Column("tinyint", {
        name: "is_ownership_transfer",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isOwnershipTransfer: boolean | null;

    @Column("tinyint", {
        name: "is_data_pushed_to_used_car",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isDataPushedToUsedCar: boolean | null;

    @Column("tinyint", {
        name: "is_rh_approval",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isRhApproval: boolean | null;

    @Column("int", { name: "pos_id", nullable: true })
    posId: number | null;

    @Column("tinyint", { name: "pos_state", nullable: true })
    posState: number | null;

    @Column("tinyint", { name: "is_data_synch_to_replica", nullable: true })
    isDataSynchToReplica: number | null;

    @Column("tinyint", {
        name: "is_dealer_moved",
        nullable: true,
        comment: "dealer movement ( 0 : Not moved, else : Moved count)",
    })
    isDealerMoved: number | null;

    @Column("tinyint", { name: "is_html_to_pdf_created", nullable: true })
    isHtmlToPdfCreated: number | null;

    @Column("tinyint", { name: "is_case_picked", default: () => "'0'" })
    isCasePicked: number;

    @Column("tinyint", {
        name: "is_resubmit_proposal",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isResubmitProposal: boolean | null;

    @Column("tinyint", {
        name: "is_payout_locked",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isPayoutLocked: boolean | null;

    @Column("int", { name: "payout", nullable: true })
    payout: number | null;

    @Column("int", { name: "premium_payout", nullable: true })
    premiumPayout: number | null;

    @Column("int", { name: "addon_payout", nullable: true })
    addonPayout: number | null;

    @Column("tinyint", {
        name: "is_duplicate_closed",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isDuplicateClosed: boolean | null;

    @Column("text", { name: "duplicate_fields", nullable: true })
    duplicateFields: string | null;

    @Column("tinyint", { name: "is_bulk_booking", nullable: true })
    isBulkBooking: number | null;

    @Column("tinyint", { name: "bulk_booking_approval", nullable: true })
    bulkBookingApproval: number | null;

    @Column("int", { name: "is_payment_before_proposal_journey", nullable: true })
    isPaymentBeforeProposalJourney: number | null;

    @Column("int", { name: "is_renewal_dealer_updated", default: () => "'0'" })
    isRenewalDealerUpdated: number | null;

    @Column("tinyint", {
        name: "is_od_lead_pushed_to_lmw",
        default: 0,
    })
    isOdLeadPushedToLmw: number;
}
