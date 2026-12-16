import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("idx_status", ["status"], {})
@Index("dealerId", ["dealerId"], {})
@Index("mobile", ["mobile"], {})
@Index("city", ["city"], {})
@Index("tbl_dealer_info_idx_dealer_id_city", ["dealerId", "city"], {})
@Index("channel_type", ["channelType", "channelSubType"], {})
@Index("channel_sub_type", ["channelSubType"], {})
@Index("iam_uuid", ["iamUuid"], {})
@Index("dealer_gcd_id", ["dealerGcdId"], {})
@Index("channel_type_2", ["channelType"], {})
@Entity("tbl_dealer_info", { schema: "itms_staging" })
export class TblDealerInfo {
    @PrimaryGeneratedColumn({ type: "int", name: "id" })
    id: number;

    @Column("varchar", {
        name: "dealer_gcd_id",
        nullable: true,
        length: 225,
        default: () => "'NULL'",
    })
    dealerGcdId: string | null;

    @Column("varchar", { name: "first_name", length: 255 })
    firstName: string;

    @Column("varchar", { name: "last_name", nullable: true, length: 255 })
    lastName: string | null;

    @Column("enum", { name: "gender", nullable: true, enum: ["M", "F"] })
    gender: "M" | "F" | null;

    @Column("varchar", { name: "email", nullable: true, length: 255 })
    email: string | null;

    @Column("varchar", { name: "mobile", length: 255 })
    mobile: string;

    @Column("int", {
        name: "status",
        comment: "'0'-inactive,'1'->active",
        default: () => "'0'",
    })
    status: number;

    @Column("datetime", { name: "added" })
    added: Date;

    @Column("int", { name: "added_by", nullable: true, default: () => "'0'" })
    addedBy: number | null;

    @Column("timestamp", {
        name: "modified",
        default: () => "'0000-00-00 00:00:00'",
    })
    modified: Date;

    @Column("varchar", { name: "user_address", length: 255 })
    userAddress: string;

    @Column("int", { name: "city" })
    city: number;

    @Column("int", { name: "dealer_id", nullable: true })
    dealerId: number | null;

    @Column("int", {
        name: "referred_by_dealer",
        nullable: true,
        default: () => "'0'",
    })
    referredByDealer: number | null;

    @Column("varchar", {
        name: "tenant_uuid",
        nullable: true,
        length: 255,
        default: () => "''",
    })
    tenantUuid: string | null;

    @Column("bigint", { name: "tenant_id", nullable: true, default: () => "'0'" })
    tenantId: string | null;

    @Column("varchar", {
        name: "iam_uuid",
        nullable: true,
        length: 255,
        default: () => "''",
    })
    iamUuid: string | null;

    @Column("int", { name: "orignal_dealer_id", nullable: true })
    orignalDealerId: number | null;

    @Column("varchar", { name: "dealer_org", length: 255 })
    dealerOrg: string;

    @Column("varchar", { name: "city_name", length: 200 })
    cityName: string;

    @Column("int", { name: "pincode", nullable: true })
    pincode: number | null;

    @Column("int", { name: "bm_id", nullable: true })
    bmId: number | null;

    @Column("varchar", { name: "bm_name", nullable: true, length: 255 })
    bmName: string | null;

    @Column("varchar", { name: "bm_mobile", nullable: true, length: 20 })
    bmMobile: string | null;

    @Column("varchar", { name: "bm_email", nullable: true, length: 255 })
    bmEmail: string | null;

    @Column("int", { name: "payout_region_id", nullable: true })
    payoutRegionId: number | null;

    @Column("tinyint", {
        name: "dealer_type",
        nullable: true,
        comment: "1=>Dealer,3=>DSA,4=>PX_DSA",
        width: 1,
    })
    dealerType: boolean | null;

    @Column("tinyint", {
        name: "channel_type",
        nullable: true,
        comment: "1=>Dealer,3=>DSA,4=>PX_DSA",
        width: 1,
        default: () => "'1'",
    })
    channelType: boolean | null;

    @Column("tinyint", {
        name: "channel_sub_type",
        nullable: true,
        comment: "1=>Retail,2=>Aggregator,3=>Saathi",
        width: 1,
    })
    channelSubType: boolean | null;

    @Column("tinyint", {
        name: "channel_status_reason",
        nullable: true,
        default: () => "'0'",
    })
    channelStatusReason: number | null;

    @Column("tinyint", { name: "business_source", nullable: true })
    businessSource: number | null;

    @Column("tinyint", {
        name: "insta_payout",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    instaPayout: boolean | null;

    @Column("tinyint", {
        name: "is_allowed",
        nullable: true,
        default: () => "'1'",
    })
    isAllowed: number | null;

    @Column("tinyint", {
        name: "is_sub_user",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isSubUser: boolean | null;

    @Column("int", { name: "mobile_count", nullable: true, default: () => "'1'" })
    mobileCount: number | null;

    @Column("datetime", { name: "effective_date", nullable: true })
    effectiveDate: Date | null;

    @Column("tinyint", {
        name: "is_activated",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isActivated: boolean | null;

    @Column("datetime", { name: "activation_date", nullable: true })
    activationDate: Date | null;

    @Column("tinyint", {
        name: "is_life_activated",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isLifeActivated: boolean | null;

    @Column("tinyint", {
        name: "is_health_activated",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isHealthActivated: boolean | null;

    @Column("datetime", { name: "life_activation_date", nullable: true })
    lifeActivationDate: Date | null;

    @Column("datetime", { name: "health_activation_date", nullable: true })
    healthActivationDate: Date | null;

    @Column("tinyint", {
        name: "is_priority_agent",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isPriorityAgent: boolean | null;

    @Column("tinyint", { name: "irda_registered", nullable: true, width: 1 })
    irdaRegistered: boolean | null;

    @Column("tinyint", {
        name: "is_motor_pre_qc_enabled",
        nullable: true,
        width: 1,
    })
    isMotorPreQcEnabled: boolean | null;

    @Column("tinyint", {
        name: "is_health_pre_qc_enabled",
        nullable: true,
        width: 1,
    })
    isHealthPreQcEnabled: boolean | null;
}
