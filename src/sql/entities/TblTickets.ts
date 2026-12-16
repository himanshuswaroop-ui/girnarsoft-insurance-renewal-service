import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("tbl_tickets_ticket_id_2", ["ticketId"], { unique: true })
@Index("tbl_tickets_created", ["created"], {})
@Index("tbl_tickets_created_by", ["createdBy"], {})
@Index("tbl_tickets_first_name", ["firstName", "lastName"], {})
@Index("tbl_tickets_id", ["id"], {})
@Index("tbl_tickets_mobile", ["mobile"], {})
@Index("tbl_tickets_product_id", ["productId"], {})
@Index("tbl_tickets_reason_id", ["reasonId"], {})
@Index("tbl_tickets_sub_status", ["subStatus"], {})
@Index("tbl_tickets_type", ["type"], {})
@Index("tbl_tickets_updated_by", ["updatedBy"], {})
@Index("tbl_tickets_vehicle_id", ["vehicleId"], {})
@Index("tbl_tickets_agent_id", ["agentId"], {})
@Index("tbl_tickets_status", ["status"], {})
@Index("assign_to", ["assignTo"], {})
@Index("updated_timestamp", ["updatedTimestamp"], {})
@Index("modified", ["modified"], {})
@Index("customer_uuid", ["customerUuid"], {})
@Index("plan_type", ["planType"], {})
@Index("group_id", ["groupId"], {})
@Entity("tbl_tickets", { schema: "itms_staging" })
export class TblTickets {
    @PrimaryGeneratedColumn({ type: "bigint", name: "id" })
    id: string;

    @Column("varchar", { name: "user_uuid", length: 255, default: () => "''" })
    userUuid: string;

    @Column("varchar", {
        name: "ticket_id",
        nullable: true,
        unique: true,
        length: 50,
    })
    ticketId: string | null;

    @Column("bigint", { name: "group_id", nullable: true, default: () => "'0'" })
    groupId: string | null;

    @Column("char", { name: "customer_uuid", length: 36 })
    customerUuid: string;

    @Column("varchar", { name: "card_number", nullable: true, length: 100 })
    cardNumber: string | null;

    @Column("varchar", { name: "how_ticket_id", nullable: true, length: 50 })
    howTicketId: string | null;

    @Column("int", { name: "type" })
    type: number;

    @Column("int", { name: "sub_type", default: () => "'0'" })
    subType: number;

    @Column("int", { name: "vehicle_id", nullable: true })
    vehicleId: number | null;

    @Column("varchar", { name: "source", nullable: true, length: 50 })
    source: string | null;

    @Column("tinyint", { name: "schedule_later", width: 1, default: () => "'0'" })
    scheduleLater: boolean;

    @Column("tinytext", { name: "stuck_up_location", nullable: true })
    stuckUpLocation: string | null;

    @Column("tinytext", { name: "stuck_up_location_text", nullable: true })
    stuckUpLocationText: string | null;

    @Column("float", {
        name: "amount_paid",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    amountPaid: number | null;

    @Column("varchar", { name: "picked_by", nullable: true, length: 100 })
    pickedBy: string | null;

    @Column("varchar", { name: "supervisor", nullable: true, length: 100 })
    supervisor: string | null;

    @Column("varchar", { name: "challan_number", nullable: true, length: 150 })
    challanNumber: string | null;

    @Column("varchar", { name: "check_dd_number", nullable: true, length: 150 })
    checkDdNumber: string | null;

    @Column("varchar", {
        name: "transaction_number",
        nullable: true,
        length: 150,
    })
    transactionNumber: string | null;

    @Column("float", {
        name: "stuck_up_lat",
        nullable: true,
        precision: 10,
        scale: 7,
    })
    stuckUpLat: number | null;

    @Column("float", {
        name: "stuck_up_long",
        nullable: true,
        precision: 10,
        scale: 7,
    })
    stuckUpLong: number | null;

    @Column("varchar", { name: "service_city", nullable: true, length: 25 })
    serviceCity: string | null;

    @Column("varchar", {
        name: "customer_type",
        length: 255,
        default: () => "'DefaultType'",
    })
    customerType: string;

    @Column("varchar", { name: "aggregator_name", nullable: true, length: 100 })
    aggregatorName: string | null;

    @Column("datetime", { name: "service_date", nullable: true })
    serviceDate: Date | null;

    @Column("varchar", { name: "ref_no", nullable: true, length: 20 })
    refNo: string | null;

    @Column("enum", {
        name: "priority",
        comment: "1-High,2-Midium,3-Low",
        enum: ["1", "2", "3"],
    })
    priority: "1" | "2" | "3";

    @Column("int", { name: "assignee", nullable: true })
    assignee: number | null;

    @Column("float", {
        name: "assignee_service_price",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    assigneeServicePrice: number | null;

    @Column("float", {
        name: "total_service_price",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    totalServicePrice: number | null;

    @Column("enum", {
        name: "payment_mode",
        nullable: true,
        enum: ["cash", "cheque", "dd", "online"],
        default: () => "'cash'",
    })
    paymentMode: "cash" | "cheque" | "dd" | "online" | null;

    @Column("varchar", { name: "assignee_type", nullable: true, length: 100 })
    assigneeType: string | null;

    @Column("int", { name: "assign_to", nullable: true, default: () => "'0'" })
    assignTo: number | null;

    @Column("int", { name: "end_read", nullable: true, default: () => "'0'" })
    endRead: number | null;

    @Column("enum", {
        name: "case_source",
        comment: "1-Email,2-Direct",
        enum: ["1", "2"],
    })
    caseSource: "1" | "2";

    @Column("varchar", { name: "email_id", nullable: true, length: 150 })
    emailId: string | null;

    @Column("varchar", { name: "alt_email_id", nullable: true, length: 100 })
    altEmailId: string | null;

    @Column("varchar", { name: "first_name", nullable: true, length: 100 })
    firstName: string | null;

    @Column("varchar", { name: "last_name", nullable: true, length: 100 })
    lastName: string | null;

    @Column("varchar", { name: "mobile", nullable: true, length: 255 })
    mobile: string | null;

    @Column("varchar", { name: "alt_mobile", nullable: true, length: 255 })
    altMobile: string | null;

    @Column("int", { name: "product_id" })
    productId: number;

    @Column("int", { name: "status" })
    status: number;

    @Column("int", { name: "sub_status" })
    subStatus: number;

    @Column("tinyint", {
        name: "dependency_for_pending",
        nullable: true,
        width: 1,
    })
    dependencyForPending: boolean | null;

    @Column("varchar", { name: "pending_reason", nullable: true, length: 255 })
    pendingReason: string | null;

    @Column("varchar", {
        name: "offline_payment_status_id",
        nullable: true,
        length: 10,
    })
    offlinePaymentStatusId: string | null;

    @Column("mediumtext", { name: "resolution", nullable: true })
    resolution: string | null;

    @Column("int", { name: "created_by", nullable: true })
    createdBy: number | null;

    @Column("int", { name: "updated_by" })
    updatedBy: number;

    @Column("tinytext", { name: "additional_comments", nullable: true })
    additionalComments: string | null;

    @Column("float", {
        name: "sp_distance_travelled",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    spDistanceTravelled: number | null;

    @Column("text", { name: "service_complete_response", nullable: true })
    serviceCompleteResponse: string | null;

    @Column("tinyint", {
        name: "communication_status",
        nullable: true,
        width: 1,
        default: () => "'1'",
    })
    communicationStatus: boolean | null;

    @Column("varchar", { name: "agent_id", nullable: true, length: 11 })
    agentId: string | null;

    @Column("timestamp", {
        name: "modified",
        default: () => "'0000-00-00 00:00:00'",
    })
    modified: Date;

    @Column("datetime", { name: "created" })
    created: Date;

    @Column("int", { name: "send_feedback_sms", nullable: true })
    sendFeedbackSms: number | null;

    @Column("int", { name: "ref_dealer_id", nullable: true })
    refDealerId: number | null;

    @Column("int", { name: "org_dealer_id", nullable: true })
    orgDealerId: number | null;

    @Column("varchar", { name: "asset_name", nullable: true, length: 150 })
    assetName: string | null;

    @Column("int", { name: "reason_id", nullable: true })
    reasonId: number | null;

    @Column("int", { name: "bulk_upload_status", default: () => "'0'" })
    bulkUploadStatus: number;

    @Column("bigint", { name: "updated_timestamp", nullable: true })
    updatedTimestamp: string | null;

    @Column("bigint", { name: "cancellation_reason", nullable: true })
    cancellationReason: string | null;

    @Column("text", { name: "comments", nullable: true })
    comments: string | null;

    @Column("int", {
        name: "shared_quote_cnt",
        nullable: true,
        default: () => "'0'",
    })
    sharedQuoteCnt: number | null;

    @Column("int", { name: "case_types", nullable: true })
    caseTypes: number | null;

    @Column("int", {
        name: "plan_type",
        nullable: true,
        comment: "1. opd  2.ipdOpd",
    })
    planType: number | null;

    @Column("varchar", { name: "branch_name", nullable: true, length: 50 })
    branchName: string | null;

    @Column("varchar", { name: "branch_code", nullable: true, length: 50 })
    branchCode: string | null;
}
