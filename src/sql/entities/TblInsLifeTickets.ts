import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("id", ["id", "ticketId", "customerUuid", "sourceCreatorId", "dealerId", "insurerId"], {})
@Entity("tbl_ins_life_tickets", { schema: "itms_staging" })
export class TblInsLifeTickets {
    @PrimaryGeneratedColumn({ type: "int", name: "id", unsigned: true })
    id: number;

    @Column("int", { name: "ticket_id", unsigned: true })
    ticketId: number;

    @Column("varchar", { name: "middelware_id", length: 100 })
    middelwareId: string;

    @Column("char", { name: "customer_uuid", length: 36 })
    customerUuid: string;

    @Column("varchar", { name: "source", length: 50 })
    source: string;

    @Column("varchar", { name: "sub_source", length: 50 })
    subSource: string;

    @Column("tinyint", {
        name: "sourcing_type",
        nullable: true,
        comment: "1=Direct,2=Indirect",
        unsigned: true,
    })
    sourcingType: number | null;

    @Column("tinyint", {
        name: "ecs_type",
        nullable: true,
        comment: "1=Yes,2=No",
        unsigned: true,
    })
    ecsType: number | null;

    @Column("decimal", {
        name: "rider_total_amount",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    riderTotalAmount: string | null;

    @Column("decimal", {
        name: "rider_tax",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    riderTax: string | null;

    @Column("decimal", {
        name: "rider_premium_amount",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    riderPremiumAmount: string | null;

    @Column("tinyint", { name: "rider_opted", nullable: true, unsigned: true })
    riderOpted: number | null;

    @Column("varchar", { name: "policy_medium", length: 20 })
    policyMedium: string;

    @Column("int", { name: "dealer_id", nullable: true, unsigned: true })
    dealerId: number | null;

    @Column("bigint", { name: "tenant_id", nullable: true, default: () => "'0'" })
    tenantId: string | null;

    @Column("int", { name: "insurer_id" })
    insurerId: number;

    @Column("varchar", { name: "insurer_name", length: 255 })
    insurerName: string;

    @Column("varchar", { name: "insurer_trim_name", nullable: true, length: 255 })
    insurerTrimName: string | null;

    @Column("varchar", { name: "insurer_slug", nullable: true, length: 255 })
    insurerSlug: string | null;

    @Column("int", { name: "plan_id" })
    planId: number;

    @Column("varchar", { name: "plan_name", length: 100 })
    planName: string;

    @Column("varchar", { name: "plan_name_slug", nullable: true, length: 100 })
    planNameSlug: string | null;

    @Column("varchar", { name: "sub_plan_name", nullable: true, length: 100 })
    subPlanName: string | null;

    @Column("varchar", {
        name: "sub_plan_name_slug",
        nullable: true,
        length: 100,
    })
    subPlanNameSlug: string | null;

    @Column("varchar", { name: "product_type", nullable: true, length: 20 })
    productType: string | null;

    @Column("varchar", { name: "product_type_slug", nullable: true, length: 100 })
    productTypeSlug: string | null;

    @Column("varchar", { name: "plan_type", nullable: true, length: 20 })
    planType: string | null;

    @Column("varchar", { name: "plan_type_slug", nullable: true, length: 100 })
    planTypeSlug: string | null;

    @Column("varchar", { name: "plan_sub_type", nullable: true, length: 50 })
    planSubType: string | null;

    @Column("smallint", { name: "pending_on", nullable: true })
    pendingOn: number | null;

    @Column("varchar", {
        name: "plan_sub_type_slug",
        nullable: true,
        length: 100,
    })
    planSubTypeSlug: string | null;

    @Column("tinyint", {
        name: "proposal_filled",
        nullable: true,
        unsigned: true,
    })
    proposalFilled: number | null;

    @Column("varchar", { name: "policy_case_id", nullable: true, length: 50 })
    policyCaseId: string | null;

    @Column("int", { name: "source_creator_id", nullable: true, unsigned: true })
    sourceCreatorId: number | null;

    @Column("int", { name: "team_lead_id", nullable: true, unsigned: true })
    teamLeadId: number | null;

    @Column("int", { name: "b2c_agent_id", nullable: true, unsigned: true })
    b2cAgentId: number | null;

    @Column("varchar", { name: "sum_assured", nullable: true, length: 50 })
    sumAssured: string | null;

    @Column("varchar", { name: "guaranteed_benefit", nullable: true, length: 50 })
    guaranteedBenefit: string | null;

    @Column("varchar", { name: "case_type", nullable: true, length: 20 })
    caseType: string | null;

    @Column("smallint", { name: "attribution_type", default: () => "'0'" })
    attributionType: number;

    @Column("int", {
        name: "gst_waiver",
        nullable: true,
        comment: "0 - NA, 1-Yes, 2-No",
    })
    gstWaiver: number | null;

    @Column("decimal", {
        name: "premium_amount",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    premiumAmount: string | null;

    @Column("decimal", { name: "tax", nullable: true, precision: 10, scale: 2 })
    tax: string | null;

    @Column("float", {
        name: "tax_percentage",
        nullable: true,
        unsigned: true,
        precision: 12,
    })
    taxPercentage: number | null;

    @Column("decimal", {
        name: "total_premium",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    totalPremium: string | null;

    @Column("varchar", { name: "proposer_number", nullable: true, length: 50 })
    proposerNumber: string | null;

    @Column("varchar", { name: "policy_number", nullable: true, length: 50 })
    policyNumber: string | null;

    @Column("varchar", {
        name: "policy_number_search",
        nullable: true,
        length: 100,
    })
    policyNumberSearch: string | null;

    @Column("varchar", { name: "policy_term", nullable: true, length: 20 })
    policyTerm: string | null;

    @Column("datetime", { name: "policy_start_date", nullable: true })
    policyStartDate: Date | null;

    @Column("datetime", { name: "policy_end_date", nullable: true })
    policyEndDate: Date | null;

    @Column("datetime", { name: "policy_issue_date", nullable: true })
    policyIssueDate: Date | null;

    @Column("varchar", {
        name: "insurer_doc_status",
        nullable: true,
        length: 255,
    })
    insurerDocStatus: string | null;

    @Column("tinyint", {
        name: "doc_available_status",
        nullable: true,
        comment: "0 - UnProcessed 1-Doc Available,2-Doc Not Available",
    })
    docAvailableStatus: number | null;

    @Column("varchar", { name: "policy_doc_path", nullable: true, length: 512 })
    policyDocPath: string | null;

    @Column("int", { name: "cancel_id", nullable: true })
    cancelId: number | null;

    @Column("datetime", { name: "cancel_date", nullable: true })
    cancelDate: Date | null;

    @Column("datetime", { name: "refund_date", nullable: true })
    refundDate: Date | null;

    @Column("datetime", { name: "request_date", nullable: true })
    requestDate: Date | null;

    @Column("datetime", { name: "booking_date", nullable: true })
    bookingDate: Date | null;

    @Column("datetime", { name: "policy_release_date", nullable: true })
    policyReleaseDate: Date | null;

    @Column("int", { name: "booked_by", nullable: true })
    bookedBy: number | null;

    @Column("timestamp", {
        name: "created_at",
        default: () => "CURRENT_TIMESTAMP",
    })
    createdAt: Date;

    @Column("datetime", { name: "updated_at", nullable: true })
    updatedAt: Date | null;

    @Column("datetime", { name: "last_modified", nullable: true })
    lastModified: Date | null;

    @Column("varchar", { name: "policy_status", nullable: true })
    policyStatus: string | null;

    @Column("varchar", { name: "lms_ref_id", nullable: true })
    lmsRefId: string | null;
}
