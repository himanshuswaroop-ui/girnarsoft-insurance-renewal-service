import { Column, Entity } from "typeorm";

@Entity("tbl_policy_details", { schema: "itms_staging" })
export class TblPolicyDetails {
    @Column("bigint", { primary: true, name: "ticket_id" })
    ticketId: string;

    @Column("varchar", { name: "tenant_uuid", nullable: true, length: 255, default: () => "''" })
    tenantUuid: string | null;

    @Column("varchar", {
        name: "tenant_id",
        nullable: true,
        length: 255,
        default: () => "''",
    })
    tenantId: string | null;

    @Column("varchar", {
        name: "commission_type_flag",
        nullable: true,
        length: 10,
    })
    commissionTypeFlag: string | null;

    @Column("varchar", {
        name: "commission_rule_id",
        nullable: true,
        length: 255,
    })
    commissionRuleId: string | null;

    @Column("int", { name: "commission_points", nullable: true })
    commissionPoints: number | null;

    @Column("varchar", {
        name: "commission_rule_name",
        nullable: true,
        length: 255,
    })
    commissionRuleName: string | null;

    @Column("varchar", {
        name: "commission_reward_error",
        nullable: true,
        length: 255,
    })
    commissionRewardError: string | null;

    @Column("varchar", {
        name: "bitly_url",
        nullable: true,
        length: 255,
    })
    bitlyUrl: string | null;

    @Column("datetime", { name: "cheque_portal_lock_tat", nullable: true })
    chequePortalLockTat: Date | null;
}
