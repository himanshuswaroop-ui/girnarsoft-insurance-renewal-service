import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity("tbl_ins_offline_quote_request", { schema: "itms_staging" })
export class TblInsOfflineQuoteRequest {
    @PrimaryGeneratedColumn({ type: "bigint", name: "id" })
    id: number;

    @Column("int", { name: "ticket_id" })
    ticketId: number;

    @Column("char", { name: "customer_uuid", length: 36 })
    customerUuid: string;

    @Column("smallint", { name: "case_type", nullable: true })
    caseType: number | null;

    @Column("tinyint", { name: "is_inspected", nullable: true, width: 1 })
    isInspected: boolean | null;

    @Column("smallint", { name: "policy_type", nullable: true })
    policyType: number | null;

    @Column("smallint", { name: "policy_tenure", nullable: true })
    policyTenure: number | null;

    @Column("smallint", { name: "od_tenure", nullable: true })
    odTenure: number | null;

    @Column("smallint", { name: "tp_tenure", nullable: true })
    tpTenure: number | null;

    @Column("tinyint", { name: "registration_type", nullable: true, width: 1 })
    registrationType: boolean | null;

    @Column("int", { name: "vehicle_id" })
    vehicleId: number;

    @Column("tinyint", { name: "claim_taken", nullable: true, width: 1 })
    claimTaken: boolean | null;

    @Column("tinyint", { name: "previous_ncb", nullable: true, width: 1 })
    previousNcb: boolean | null;

    @Column("int", { name: "ncb_percentage", nullable: true })
    ncbPercentage: number | null;

    @Column("tinyint", { name: "cng_lpg_kit", nullable: true, width: 1 })
    cngLpgKit: boolean | null;

    @Column("tinyint", { name: "kit_type", nullable: true, width: 1 })
    kitType: boolean | null;

    @Column("varchar", { name: "cng_lpg_value", nullable: true, length: 50 })
    cngLpgValue: string | null;

    @Column("tinyint", { name: "add_ons", width: 1, default: () => "'0'" })
    addOns: boolean;

    @Column("int", { name: "add_ons_premium", nullable: true })
    addOnsPremium: number | null;

    @Column("int", { name: "preffered_idv", nullable: true })
    prefferedIdv: number | null;

    @Column("varchar", { name: "preffered_addons", nullable: true, length: 1024 })
    prefferedAddons: string | null;

    @Column("varchar", {
        name: "inspection_address",
        nullable: true,
        length: 255,
    })
    inspectionAddress: string | null;

    @Column("int", { name: "inspection_pincode", nullable: true })
    inspectionPincode: number | null;

    @Column("int", { name: "inspection_city", nullable: true })
    inspectionCity: number | null;

    @Column("int", { name: "inspection_mobile", nullable: true })
    inspectionMobile: number | null;

    @Column("varchar", { name: "inspection_id", nullable: true, length: 45 })
    inspectionId: string | null;

    @Column("varchar", { name: "inspection_agency", nullable: true, length: 255 })
    inspectionAgency: string | null;

    @Column("int", { name: "inspector_number", nullable: true })
    inspectorNumber: number | null;

    @Column("datetime", { name: "inspection_datetime", nullable: true })
    inspectionDatetime: Date | null;

    @Column("int", { name: "inspection_validity_hours", nullable: true })
    inspectionValidityHours: number | null;

    @Column("varchar", { name: "payment_link", nullable: true, length: 255 })
    paymentLink: string | null;

    @Column("datetime", { name: "payment_link_expiry", nullable: true })
    paymentLinkExpiry: Date | null;

    @Column("int", { name: "source_creator_id", nullable: true })
    sourceCreatorId: number | null;

    @Column("tinyint", { name: "within_90_days", nullable: true, width: 1 })
    within_90Days: boolean | null;

    @Column("varchar", { name: "source", nullable: true, length: 15 })
    source: string | null;

    @Column("int", { name: "car_id", nullable: true, default: () => "'0'" })
    carId: number | null;

    @Column("varchar", { name: "inspection_report", nullable: true, length: 265 })
    inspectionReport: string | null;

    @Column("tinyint", { name: "inspection_type", nullable: true })
    inspectionType: number | null;

    @Column("int", { name: "broker_id", nullable: true, default: () => "'8'" })
    brokerId: number | null;

    @Column("varchar", {
        name: "broker_name",
        nullable: true,
        length: 255,
        default: () => "'GIBPL'",
    })
    brokerName: string | null;

    @Column("varchar", { name: "payment_mode", nullable: true, length: 20 })
    paymentMode: string | null;

    @Column("int", { name: "cheque_number", nullable: true })
    chequeNumber: number | null;

    @Column("decimal", {
        name: "cheque_amount",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    chequeAmount: string | null;

    @Column("date", { name: "cheque_date", nullable: true })
    chequeDate: string | null;

    @Column("varchar", {
        name: "cheque_in_favour_of",
        nullable: true,
        length: 255,
    })
    chequeInFavourOf: string | null;

    @Column("varchar", { name: "branch_name", nullable: true, length: 255 })
    branchName: string | null;

    @Column("datetime", { name: "issuance_date", nullable: true })
    issuanceDate: Date | null;

    @Column("int", { name: "insurer_id", nullable: true })
    insurerId: number | null;

    @Column("int", { name: "gibpl_insurer_id", nullable: true })
    gibplInsurerId: number | null;

    @Column("varchar", { name: "insurer_name", nullable: true, length: 255 })
    insurerName: string | null;

    @Column("varchar", {
        name: "insurer_name_trimmed",
        nullable: true,
        length: 100,
    })
    insurerNameTrimmed: string | null;

    @Column("varchar", {
        name: "insurer_branch_location",
        nullable: true,
        length: 50,
    })
    insurerBranchLocation: string | null;

    @Column("int", { name: "idv_offered", nullable: true })
    idvOffered: number | null;

    @Column("int", { name: "final_od", nullable: true })
    finalOd: number | null;

    @Column("int", { name: "total_third_party", nullable: true })
    totalThirdParty: number | null;

    @Column("int", { name: "service_tax_amount", nullable: true })
    serviceTaxAmount: number | null;

    @Column("varchar", { name: "service_tax_number", nullable: true, length: 45 })
    serviceTaxNumber: string | null;

    @Column("varchar", { name: "quote_request_type", nullable: true, length: 45 })
    quoteRequestType: string | null;

    @Column("int", { name: "od_discount", nullable: true })
    odDiscount: number | null;

    @Column("decimal", {
        name: "od_discount_value",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    odDiscountValue: string | null;

    @Column("decimal", {
        name: "premium",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    premium: string | null;

    @Column("int", { name: "ncb_given_on_new_policy", nullable: true })
    ncbGivenOnNewPolicy: number | null;

    @Column("decimal", {
        name: "ncb_amount",
        nullable: true,
        precision: 10,
        scale: 2,
    })
    ncbAmount: string | null;

    @Column("int", { name: "ncb_recovery_amount", nullable: true })
    ncbRecoveryAmount: number | null;

    @Column("tinyint", {
        name: "is_zero_dep",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isZeroDep: boolean | null;

    @Column("int", { name: "zero_dep_premium", nullable: true })
    zeroDepPremium: number | null;

    @Column("tinyint", {
        name: "is_consumables",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isConsumables: boolean | null;

    @Column("int", { name: "consumables_premium", nullable: true })
    consumablesPremium: number | null;

    @Column("tinyint", {
        name: "is_engine_protection",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isEngineProtection: boolean | null;

    @Column("int", { name: "engine_protection_premium", nullable: true })
    engineProtectionPremium: number | null;

    @Column("tinyint", {
        name: "is_ncb_protection",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isNcbProtection: boolean | null;

    @Column("int", { name: "ncb_protection_premium", nullable: true })
    ncbProtectionPremium: number | null;

    @Column("tinyint", {
        name: "is_invoice_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isInvoiceCover: boolean | null;

    @Column("int", { name: "invoice_cover_premium", nullable: true })
    invoiceCoverPremium: number | null;

    @Column("tinyint", {
        name: "is_key_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isKeyCover: boolean | null;

    @Column("int", { name: "key_cover_premium", nullable: true })
    keyCoverPremium: number | null;

    @Column("tinyint", { name: "is_rsa", width: 1, default: () => "'0'" })
    isRsa: boolean;

    @Column("int", { name: "rsa_premium", nullable: true })
    rsaPremium: number | null;

    @Column("tinyint", {
        name: "is_tyre_secure_cover",
        width: 1,
        default: () => "'0'",
    })
    isTyreSecureCover: boolean;

    @Column("int", { name: "tyre_secure_cover_premium", nullable: true })
    tyreSecureCoverPremium: number | null;

    @Column("tinyint", {
        name: "is_driver_cover",
        width: 1,
        default: () => "'0'",
    })
    isDriverCover: boolean;

    @Column("tinyint", {
        name: "is_owner_driver",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isOwnerDriver: boolean | null;

    @Column("int", { name: "owner_driver_premium", default: () => "'0'" })
    ownerDriverPremium: number;

    @Column("int", { name: "driver_cover_premium", nullable: true })
    driverCoverPremium: number | null;

    @Column("tinyint", {
        name: "is_passenger_cover",
        width: 1,
        default: () => "'0'",
    })
    isPassengerCover: boolean;

    @Column("int", { name: "passenger_cover_premium", nullable: true })
    passengerCoverPremium: number | null;

    @Column("tinyint", { name: "is_pa_owner_driver", default: () => "'0'" })
    isPaOwnerDriver: number;

    @Column("int", { name: "pa_owner_driver_premium", nullable: true })
    paOwnerDriverPremium: number | null;

    @Column("tinyint", { name: "is_imt_23_cover", default: () => "'0'" })
    isImt23Cover: number;

    @Column("int", { name: "imt_23_cover_premium", nullable: true })
    imt_23CoverPremium: number | null;

    @Column("tinyint", { name: "is_imt_34_cover", default: () => "'0'" })
    isImt_34Cover: number;

    @Column("int", { name: "imt_34_cover_premium", nullable: true })
    imt_34CoverPremium: number | null;

    @Column("tinyint", {
        name: "is_lobp",
        nullable: true,
        comment: "Loss of Personal Belongings",
        default: () => "'0'",
    })
    isLobp: number | null;

    @Column("int", {
        name: "lobp_premium",
        nullable: true,
        comment: "Loss of Personal Belongings",
        default: () => "'0'",
    })
    lobpPremium: number | null;

    @Column("tinyint", {
        name: "is_voluntary_deductible",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isVoluntaryDeductible: boolean | null;

    @Column("int", { name: "vd_amount", nullable: true, default: () => "'0'" })
    vdAmount: number | null;

    @Column("int", { name: "vd_premium", nullable: true })
    vdPremium: number | null;

    @Column("date", { name: "pre_policy_exp_date", nullable: true })
    prePolicyExpDate: string | null;

    @Column("int", { name: "pre_policy_insurer_id", nullable: true })
    prePolicyInsurerId: number | null;

    @Column("varchar", {
        name: "preffered_insurer_id",
        nullable: true,
        length: 255,
    })
    prefferedInsurerId: string | null;

    @Column("varchar", {
        name: "pre_policy_insurer_name",
        nullable: true,
        length: 50,
    })
    prePolicyInsurerName: string | null;

    @Column("varchar", { name: "pre_policy_number", nullable: true, length: 45 })
    prePolicyNumber: string | null;

    @Column("date", { name: "new_policy_start_date", nullable: true })
    newPolicyStartDate: string | null;

    @Column("date", { name: "new_policy_end_date", nullable: true })
    newPolicyEndDate: string | null;

    @Column("tinyint", {
        name: "car_financed",
        nullable: true,
        width: 1,
        default: () => "'1'",
    })
    carFinanced: boolean | null;

    @Column("varchar", { name: "finance_company_id", nullable: true, length: 25 })
    financeCompanyId: string | null;

    @Column("varchar", {
        name: "finance_company_name",
        nullable: true,
        length: 255,
    })
    financeCompanyName: string | null;

    @Column("int", { name: "issuing_bank_id", nullable: true })
    issuingBankId: number | null;

    @Column("varchar", { name: "issuing_bank_name", nullable: true, length: 255 })
    issuingBankName: string | null;

    @Column("datetime", {
        name: "created",
        default: () => "'0000-00-00 00:00:00'",
    })
    created: Date;

    @Column("date", { name: "date_of_incorporation", nullable: true })
    dateOfIncorporation: string | null;

    @Column("timestamp", { name: "modified", default: () => "CURRENT_TIMESTAMP" })
    modified: Date;

    @Column("int", { name: "dealer_id", nullable: true })
    dealerId: number | null;

    @Column("varchar", { name: "makeModelName", nullable: true, length: 255 })
    makeModelName: string | null;

    @Column("int", {
        name: "business_type",
        nullable: true,
        default: () => "'2'",
    })
    businessType: number | null;

    @Column("int", { name: "state_rank", nullable: true })
    stateRank: number | null;

    @Column("varchar", { name: "state_token", nullable: true, length: 45 })
    stateToken: string | null;

    @Column("varchar", { name: "policy_number", nullable: true, length: 45 })
    policyNumber: string | null;

    @Column("tinyint", { name: "has_covernote", nullable: true, width: 1 })
    hasCovernote: boolean | null;

    @Column("varchar", { name: "sub_source", nullable: true, length: 45 })
    subSource: string | null;

    @Column("tinyint", { name: "is_executed_parser", nullable: true, width: 1 })
    isExecutedParser: boolean | null;

    @Column("varchar", {
        name: "finance_company_city_name",
        nullable: true,
        length: 255,
    })
    financeCompanyCityName: string | null;

    @Column("int", { name: "inspection_agency_id", nullable: true })
    inspectionAgencyId: number | null;

    @Column("varchar", { name: "case_reason_id", nullable: true, length: 255 })
    caseReasonId: string | null;

    @Column("varchar", {
        name: "case_additional_reason",
        nullable: true,
        length: 100,
    })
    caseAdditionalReason: string | null;

    @Column("text", { name: "device_info", nullable: true })
    deviceInfo: string | null;

    @Column("text", { name: "remarks", nullable: true })
    remarks: string | null;

    @Column("bigint", { name: "updated_timestamp", nullable: true })
    updatedTimestamp: string | null;
}
