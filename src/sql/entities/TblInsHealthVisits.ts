import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("unique_policy_key", ["uniquePolicyKey"], { unique: true })
@Index("booking_date", ["bookingDate"], {})
@Index("ticket_id", ["ticketId"], {})
@Index("updated_at", ["updatedAt"], {})
@Index("dealer_id", ["dealerId"], {})
@Index("visit_id", ["visitId"], {})
@Index("customer_id", ["customerId"], {})
@Index("policy_number", ["policyNumber"], {})
@Index("policy_end_date", ["policyEndDate"], {})
@Index("policy_start_date", ["policyStartDate"], {})
@Index("ticket_id_2", ["ticketId", "proposerNumber"], {})
@Index("idx_proposer_number", ["proposerNumber"], {})
@Index("idx_ticket_search", ["isLatest", "bookingDate", "ticketId"], {})
@Entity("tbl_ins_health_visits", { schema: "itms_staging" })
export class TblInsHealthVisits {
    @PrimaryGeneratedColumn({ type: "bigint", name: "id" })
    id: string;

    @Column("varchar", { name: "visit_id", length: 255 })
    visitId: string;

    @Column("char", { name: "customer_id", length: 36 })
    customerId: string;

    @Column("bigint", { name: "ticket_id", nullable: true })
    ticketId: string | null;

    @Column("varchar", {
        name: "gibpl_proposal_id",
        length: 50,
        default: () => "''",
    })
    gibplProposalId: string;

    @Column("tinyint", {
        name: "group_id",
        nullable: true,
        unsigned: true,
        default: () => "'1'",
    })
    groupId: number | null;

    @Column("varchar", { name: "insured_type", length: 50 })
    insuredType: string;

    @Column("tinyint", {
        name: "business_type",
        comment: "1: Retail, 2:Group",
        width: 1,
        default: () => "'1'",
    })
    businessType: boolean;

    @Column("tinyint", {
        name: "port_medical_required",
        nullable: true,
        comment: "1: Yes, 2:No",
        width: 1,
        default: () => "'0'",
    })
    portMedicalRequired: boolean | null;

    @Column("tinyint", {
        name: "group_policy_type",
        nullable: true,
        comment: "1: GPA, 2:GMC",
        width: 1,
        default: () => "'0'",
    })
    groupPolicyType: boolean | null;

    @Column("tinyint", {
        name: "retail_policy_type",
        nullable: true,
        comment: "1: RPA, 2:RMC",
        width: 1,
        default: () => "'0'",
    })
    retailPolicyType: boolean | null;

    @Column("varchar", { name: "previous_policy_no", nullable: true, length: 50 })
    previousPolicyNo: string | null;

    @Column("decimal", { name: "sum_assured", precision: 10, scale: 2 })
    sumAssured: string;

    @Column("varchar", { name: "max_gender", nullable: true, length: 6 })
    maxGender: string | null;

    @Column("tinyint", {
        name: "max_age",
        nullable: true,
        unsigned: true,
        default: () => "'0'",
    })
    maxAge: number | null;

    @Column("varchar", { name: "members", length: 100 })
    members: string;

    @Column("int", {
        name: "max_age_child",
        nullable: true,
        unsigned: true,
        default: () => "'0'",
    })
    maxAgeChild: number | null;

    @Column("varchar", {
        name: "ip_address",
        nullable: true,
        length: 255,
        default: () => "'NA'",
    })
    ipAddress: string | null;

    @Column("int", {
        name: "source_creator_id",
        nullable: true,
        unsigned: true,
        default: () => "'0'",
    })
    sourceCreatorId: number | null;

    @Column("int", {
        name: "dealer_id",
        nullable: true,
        unsigned: true,
        default: () => "'0'",
    })
    dealerId: number | null;

    @Column("bigint", { name: "tenant_id", nullable: true, default: () => "'0'" })
    tenantId: string | null;

    @Column("int", {
        name: "policy_business_type",
        unsigned: true,
        default: () => "'0'",
    })
    policyBusinessType: number;

    @Column("varchar", { name: "source", length: 50, default: () => "'NA'" })
    source: string;

    @Column("varchar", { name: "sub_source", length: 50, default: () => "'NA'" })
    subSource: string;

    @Column("varchar", {
        name: "policy_medium",
        length: 50,
        default: () => "'NA'",
    })
    policyMedium: string;

    @Column("varchar", {
        name: "policy_type",
        nullable: true,
        length: 50,
        default: () => "'NA'",
    })
    policyType: string | null;

    @Column("varchar", { name: "insurer_name", length: 255 })
    insurerName: string;

    @Column("varchar", { name: "insurer_trim_name", nullable: true, length: 100 })
    insurerTrimName: string | null;

    @Column("varchar", { name: "insurer_slug", nullable: true, length: 50 })
    insurerSlug: string | null;

    @Column("varchar", { name: "insurer_logo", nullable: true, length: 512 })
    insurerLogo: string | null;

    @Column("varchar", { name: "plan_name", length: 255 })
    planName: string;

    @Column("varchar", { name: "plan_slug", nullable: true, length: 100 })
    planSlug: string | null;

    @Column("varchar", { name: "ref_id", nullable: true, length: 100 })
    refId: string | null;

    @Column("int", { name: "insurer_id", nullable: true })
    insurerId: number | null;

    @Column("int", { name: "plan_id", nullable: true })
    planId: number | null;

    @Column("varchar", {
        name: "policy_case_id",
        nullable: true,
        length: 50,
        default: () => "'NA'",
    })
    policyCaseId: string | null;

    @Column("enum", { name: "case_type", nullable: true, enum: ["0", "1"] })
    caseType: "0" | "1" | null;

    @Column("decimal", {
        name: "premium_amount",
        precision: 10,
        scale: 2,
        default: () => "'0.00'",
    })
    premiumAmount: string;

    @Column("decimal", {
        name: "tax",
        precision: 10,
        scale: 2,
        default: () => "'0.00'",
    })
    tax: string;

    @Column("decimal", {
        name: "total_amount",
        precision: 10,
        scale: 2,
        default: () => "'0.00'",
    })
    totalAmount: string;

    @Column("tinyint", { name: "emi_type", nullable: true, unsigned: true })
    emiType: number | null;

    @Column("decimal", {
        name: "deductible",
        nullable: true,
        precision: 10,
        scale: 2,
        default: () => "'0.00'",
    })
    deductible: string | null;

    @Column("varchar", {
        name: "plan_type",
        nullable: true,
        length: 20,
        default: () => "'Base Plan'",
    })
    planType: string | null;

    @Column("varchar", { name: "payment_mode", nullable: true, length: 20 })
    paymentMode: string | null;

    @Column("int", { name: "cancel_id", nullable: true })
    cancelId: number | null;

    @Column("datetime", { name: "cancel_date", nullable: true })
    cancelDate: Date | null;

    @Column("int", {
        name: "refund_pending_reason_sub_status_id",
        nullable: true,
    })
    refundPendingReasonSubStatusId: number | null;

    @Column("text", { name: "old_premium_json", nullable: true })
    oldPremiumJson: string | null;

    @Column("varchar", {
        name: "policy_number",
        nullable: true,
        length: 50,
        default: () => "'0'",
    })
    policyNumber: string | null;

    @Column("varchar", {
        name: "proposer_number",
        nullable: true,
        length: 50,
        default: () => "'0'",
    })
    proposerNumber: string | null;

    @Column("varchar", { name: "proposer_ref_id", nullable: true, length: 50 })
    proposerRefId: string | null;

    @Column("float", {
        name: "policy_term",
        nullable: true,
        unsigned: true,
        precision: 12,
    })
    policyTerm: number | null;

    @Column("datetime", { name: "policy_start_date", nullable: true })
    policyStartDate: Date | null;

    @Column("datetime", { name: "policy_end_date", nullable: true })
    policyEndDate: Date | null;

    @Column("date", { name: "policy_issue_date", nullable: true })
    policyIssueDate: string | null;

    @Column("varchar", { name: "doc_path", nullable: true, length: 512 })
    docPath: string | null;

    @Column("varchar", { name: "bima_policy_doc", nullable: true, length: 512 })
    bimaPolicyDoc: string | null;

    @Column("datetime", { name: "request_date" })
    requestDate: Date;

    @Column("datetime", { name: "pre_policy_exp_date", nullable: true })
    prePolicyExpDate: Date | null;

    @Column("varchar", { name: "pre_insurer_name", nullable: true, length: 50 })
    preInsurerName: string | null;

    @Column("int", { name: "pre_insurer_id", nullable: true })
    preInsurerId: number | null;

    @Column("varchar", { name: "port_reason", nullable: true, length: 255 })
    portReason: string | null;

    @Column("timestamp", {
        name: "created_at",
        default: () => "CURRENT_TIMESTAMP",
    })
    createdAt: Date;

    @Column("datetime", { name: "updated_at", nullable: true })
    updatedAt: Date | null;

    @Column("datetime", { name: "booking_date", nullable: true })
    bookingDate: Date | null;

    @Column("datetime", { name: "policy_release_date", nullable: true })
    policyReleaseDate: Date | null;

    @Column("int", { name: "booked_by", nullable: true, unsigned: true })
    bookedBy: number | null;

    @Column("int", { name: "post_request_id", nullable: true })
    postRequestId: number | null;

    @Column("varchar", {
        name: "first_policy_start_date",
        nullable: true,
        length: 50,
    })
    firstPolicyStartDate: string | null;

    @Column("tinyint", { name: "renewal_tagging", nullable: true, width: 1 })
    renewalTagging: boolean | null;

    @Column("tinyint", { name: "source_tagging", nullable: true, width: 1 })
    sourceTagging: boolean | null;

    @Column("int", { name: "pre_request_id", nullable: true })
    preRequestId: number | null;

    @Column("datetime", { name: "endoresement_date", nullable: true })
    endoresementDate: Date | null;

    @Column("tinyint", { name: "gibpl_previous_policy", nullable: true })
    gibplPreviousPolicy: number | null;

    @Column("datetime", { name: "refund_initiate_date", nullable: true })
    refundInitiateDate: Date | null;

    @Column("datetime", { name: "refund_complete_date", nullable: true })
    refundCompleteDate: Date | null;

    @Column("tinyint", {
        name: "is_latest",
        nullable: true,
        width: 1,
        default: () => "'1'",
    })
    isLatest: boolean | null;

    @Column("datetime", { name: "inception_date", nullable: true })
    inceptionDate: Date | null;

    @Column("int", { name: "broker_id", default: () => "'8'" })
    brokerId: number;

    @Column("varchar", {
        name: "broker_name",
        length: 512,
        default: () => "'GIBPL'",
    })
    brokerName: string;

    @Column("text", { name: "addons", nullable: true })
    addons: string | null;

    @Column("varchar", { name: "payment_method", nullable: true, length: 50 })
    paymentMethod: string | null;

    @Column("varchar", {
        name: "unique_policy_key",
        nullable: true,
        unique: true,
        length: 255,
    })
    uniquePolicyKey: string | null;

    @Column("int", { name: "is_local_issuance", nullable: true })
    isLocalIssuance: number | null;

    @Column("varchar", { name: "local_issuance", nullable: true, length: 3 })
    localIssuance: string | null;

    @Column("text", { name: "nstp_reason", nullable: true })
    nstpReason: string | null;

    @Column("text", { name: "associated_tpa", nullable: true })
    associatedTpa: string | null;

    @Column("tinyint", { name: "is_cross_sell", nullable: true })
    isCrossSell: number | null;

    @Column("decimal", {
        name: "ageing_value_for_inception",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    ageingValueForInception: string | null;

    @Column("int", {
        name: "gibpl_retention_count",
        nullable: true,
        default: () => "'0'",
    })
    gibplRetentionCount: number | null;

    @Column("int", {
        name: "gibpl_SI_retention_count",
        nullable: true,
        default: () => "'0'",
    })
    gibplSiRetentionCount: number | null;

    @Column("varchar", {
        name: "parent_policy_number",
        nullable: true,
        length: 50,
        default: () => "'0'",
    })
    parentPolicyNumber: string | null;

    @Column("int", { name: "is_parent_id", nullable: true })
    isParentId: number | null;

    @Column("text", { name: "remark", nullable: true, default: () => "'NULL'" })
    remark: string | null;

    @Column("datetime", { name: "last_modified", nullable: true })
    lastModified: Date | null;
}
