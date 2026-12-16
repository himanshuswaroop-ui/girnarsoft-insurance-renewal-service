import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("tbl_ins_online_quote_request_ticket_id", ["ticketId"], {})
@Index("created", ["created"], {})
@Index("vehicle_id", ["vehicleId"], {})
@Index("customer_uuid", ["customerUuid"], {})
@Index("cheque_number", ["chequeNumber"], {})
@Index("pre_policy_exp_date", ["prePolicyExpDate"], {})
@Entity("tbl_ins_online_quote_request", { schema: "itms_staging" })
export class TblInsOnlineQuoteRequest {
    @PrimaryGeneratedColumn({ type: "int", name: "id" })
    id: number;

    @Column("int", { name: "ticket_id" })
    ticketId: number;

    @Column("char", { name: "customer_uuid", length: 36 })
    customerUuid: string;

    @Column("tinyint", { name: "case_type", nullable: true, width: 1 })
    caseType: boolean | null;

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

    @Column("varchar", { name: "cng_lpg_premium", nullable: true, length: 50 })
    cngLpgPremium: string | null;

    @Column("tinyint", { name: "add_ons", nullable: true, width: 1, default: () => "'0'" })
    addOns: boolean | null;

    @Column("int", { name: "add_ons_premium", nullable: true })
    addOnsPremium: number | null;

    @Column("int", { name: "preffered_idv", nullable: true })
    prefferedIdv: number | null;

    @Column("varchar", { name: "source", nullable: true, length: 15 })
    source: string | null;

    @Column("int", { name: "car_id", nullable: true, default: () => "'0'" })
    carId: number | null;

    @Column("varchar", { name: "inspection_report", nullable: true, length: 265 })
    inspectionReport: string | null;

    @Column("int", { name: "broker_id", nullable: true })
    brokerId: number | null;

    @Column("varchar", { name: "broker_name", nullable: true, length: 255 })
    brokerName: string | null;

    @Column("varchar", { name: "payment_mode", nullable: true, length: 20 })
    paymentMode: string | null;

    @Column("int", { name: "cheque_number", nullable: true })
    chequeNumber: number | null;

    @Column("int", { name: "insurer_id", nullable: true })
    insurerId: number | null;

    @Column("varchar", { name: "insurer_name", nullable: true, length: 255 })
    insurerName: string | null;

    @Column("varchar", { name: "insurer_name_trimmed", nullable: true, length: 100 })
    insurerNameTrimmed: string | null;

    @Column("int", { name: "gibpl_insurer_id", nullable: true })
    gibplInsurerId: number | null;

    @Column("int", { name: "idv_offered", nullable: true })
    idvOffered: number | null;

    @Column("int", { name: "final_od", nullable: true })
    finalOd: number | null;

    @Column("int", { name: "total_third_party", nullable: true })
    totalThirdParty: number | null;

    @Column("varchar", { name: "service_tax_amount", nullable: true, length: 25 })
    serviceTaxAmount: string | null;

    @Column("int", { name: "service_tax_rate", nullable: true })
    serviceTaxRate: number | null;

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

    @Column("int", { name: "previous_year_zero_dep", nullable: true })
    previousYearZeroDep: number | null;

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
        name: "pre_policy_insurer_name",
        nullable: true,
        length: 50,
    })
    prePolicyInsurerName: string | null;

    @Column("varchar", { name: "pre_policy_number", nullable: true, length: 50 })
    prePolicyNumber: string | null;

    @Column("datetime", { name: "new_policy_start_date", nullable: true })
    newPolicyStartDate: Date | null;

    @Column("datetime", { name: "new_policy_end_date", nullable: true })
    newPolicyEndDate: Date | null;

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

    @Column("int", {
        name: "passenger_cover",
        nullable: true,
        default: () => "'0'",
    })
    passengerCover: number | null;

    @Column("tinyint", {
        name: "is_driver_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isDriverCover: boolean | null;

    @Column("int", {
        name: "driver_cover_premium",
        nullable: true,
        default: () => "'0'",
    })
    driverCoverPremium: number | null;

    @Column("int", {
        name: "electrical_accessories_premium",
        nullable: true,
        default: () => "'0'",
    })
    electricalAccessoriesPremium: number | null;

    @Column("varchar", {
        name: "electrical_accessories_value",
        nullable: true,
        length: 50,
    })
    electricalAccessoriesValue: string | null;

    @Column("int", {
        name: "non_electrical_accessories_premium",
        nullable: true,
        default: () => "'0'",
    })
    nonElectricalAccessoriesPremium: number | null;

    @Column("tinyint", { name: "is_rsa_cover", nullable: true, width: 1 })
    isRsaCover: boolean | null;

    @Column("varchar", {
        name: "non_electrical_accessories_value",
        nullable: true,
        length: 50,
    })
    nonElectricalAccessoriesValue: string | null;

    @Column("int", { name: "rsa_premium", nullable: true, default: () => "'0'" })
    rsaPremium: number | null;

    @Column("int", { name: "basic_od_premium", nullable: true })
    basicOdPremium: number | null;

    @Column("int", { name: "other_premium", nullable: true })
    otherPremium: number | null;

    @Column("tinyint", {
        name: "is_owner_driver",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isOwnerDriver: boolean | null;

    @Column("int", { name: "owner_driver", default: () => "'0'" })
    ownerDriver: number;

    @Column("tinyint", {
        name: "owner_driver_not_opted_reason_id",
        nullable: true,
        width: 1,
    })
    ownerDriverNotOptedReasonId: boolean | null;

    @Column("int", { name: "other_discount", nullable: true })
    otherDiscount: number | null;

    @Column("int", { name: "total_tp_premium", nullable: true })
    totalTpPremium: number | null;

    @Column("int", { name: "basic_premium", nullable: true })
    basicPremium: number | null;

    @Column("int", { name: "cng_lpg_tp", nullable: true })
    cngLpgTp: number | null;

    @Column("int", { name: "windshield_cover_premium", nullable: true })
    windshieldCoverPremium: number | null;

    @Column("tinyint", {
        name: "is_lose_of_personal_beloging",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isLoseOfPersonalBeloging: boolean | null;

    @Column("int", { name: "lose_of_personal_beloging_premium", nullable: true })
    loseOfPersonalBelogingPremium: number | null;

    @Column("tinyint", {
        name: "is_emergency_transport_hotel_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isEmergencyTransportHotelCover: boolean | null;

    @Column("int", {
        name: "emergency_transport_hotel_cover_premium",
        nullable: true,
    })
    emergencyTransportHotelCoverPremium: number | null;

    @Column("tinyint", {
        name: "is_tyre_secure",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isTyreSecure: boolean | null;

    @Column("int", { name: "tyre_secure_premium", nullable: true })
    tyreSecurePremium: number | null;

    @Column("tinyint", {
        name: "is_prev_year_zero_dep",
        nullable: true,
        width: 1,
    })
    isPrevYearZeroDep: boolean | null;

    @Column("tinyint", {
        name: "is_previous_year_invoice_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isPreviousYearInvoiceCover: boolean | null;

    @Column("tinyint", {
        name: "is_previous_year_engine_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isPreviousYearEngineCover: boolean | null;

    @Column("tinyint", {
        name: "is_previous_year_tyre_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isPreviousYearTyreCover: boolean | null;

    @Column("tinyint", { name: "is_medical_cover", nullable: true, width: 1 })
    isMedicalCover: boolean | null;

    @Column("int", { name: "medical_cover_premium", nullable: true })
    medicalCoverPremium: number | null;

    @Column("tinyint", { name: "is_ambulance_cover", nullable: true, width: 1 })
    isAmbulanceCover: boolean | null;

    @Column("int", { name: "ambulance_cover_premium", nullable: true })
    ambulanceCoverPremium: number | null;

    @Column("tinyint", {
        name: "is_hydrostatic_lock_cover",
        nullable: true,
        width: 1,
    })
    isHydrostaticLockCover: boolean | null;

    @Column("int", { name: "hydrostatic_lock_cover_premium", nullable: true })
    hydrostaticLockCoverPremium: number | null;

    @Column("tinyint", { name: "is_hospital_cover", nullable: true, width: 1 })
    isHospitalCover: boolean | null;

    @Column("int", { name: "hospital_cover_premium", nullable: true })
    hospitalCoverPremium: number | null;

    @Column("tinyint", { name: "is_winshield_cover", nullable: true, width: 1 })
    isWinshieldCover: boolean | null;

    @Column("tinyint", { name: "is_loss_of_use_cover", nullable: true, width: 1 })
    isLossOfUseCover: boolean | null;

    @Column("int", { name: "loss_of_use_cover_premium", nullable: true })
    lossOfUseCoverPremium: number | null;

    @Column("int", { name: "other_tp_premium", nullable: true })
    otherTpPremium: number | null;

    @Column("datetime", {
        name: "created",
        default: () => "'0000-00-00 00:00:00'",
    })
    created: Date;

    @Column("timestamp", { name: "modified", default: () => "CURRENT_TIMESTAMP" })
    modified: Date;

    @Column("varchar", { name: "loading_premium", nullable: true, length: 50 })
    loadingPremium: string | null;

    @Column("tinyint", {
        name: "is_premium_updated",
        width: 1,
        default: () => "'0'",
    })
    isPremiumUpdated: boolean;

    @Column("tinyint", {
        name: "is_emergency_assistance_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isEmergencyAssistanceCover: boolean | null;

    @Column("int", { name: "emergency_assistance_cover_premium", nullable: true })
    emergencyAssistanceCoverPremium: number | null;

    @Column("tinyint", {
        name: "is_geographic_extension_cover",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isGeographicExtensionCover: boolean | null;

    @Column("int", { name: "geographic_extension_cover_premium", nullable: true })
    geographicExtensionCoverPremium: number | null;

    @Column("varchar", {
        name: "cheque_in_favour_of",
        nullable: true,
        length: 255,
    })
    chequeInFavourOf: string | null;

    @Column("varchar", { name: "branch_name", nullable: true, length: 123 })
    branchName: string | null;

    @Column("date", { name: "issuance_date", nullable: true })
    issuanceDate: string | null;

    @Column("int", { name: "old_pre_policy_insurer_id", nullable: true })
    oldPrePolicyInsurerId: number | null;

    @Column("int", { name: "second_year_idv", nullable: true })
    secondYearIdv: number | null;

    @Column("int", { name: "third_year_idv", nullable: true })
    thirdYearIdv: number | null;

    @Column("int", { name: "tenure", nullable: true })
    tenure: number | null;

    @Column("int", { name: "od_tenure", nullable: true })
    odTenure: number | null;

    @Column("int", { name: "tp_tenure", nullable: true })
    tpTenure: number | null;

    @Column("varchar", { name: "vehicle_category", nullable: true, length: 20 })
    vehicleCategory: string | null;

    @Column("int", { name: "vehicle_usage_type_id", nullable: true })
    vehicleUsageTypeId: number | null;

    @Column("int", { name: "no_driver_insured", nullable: true })
    noDriverInsured: number | null;

    @Column("varchar", {
        name: "vehicle_permit_usage_type",
        nullable: true,
        length: 20,
    })
    vehiclePermitUsageType: string | null;

    @Column("tinyint", { name: "is_imt_23_cover", nullable: true })
    isImt23Cover: number | null;

    @Column("int", { name: "imt_23_cover_premium", nullable: true })
    imt_23CoverPremium: number | null;

    @Column("tinyint", { name: "is_inspection_waiver", nullable: true })
    isInspectionWaiver: number | null;

    @Column("int", { name: "voluntary_discount", nullable: true })
    voluntaryDiscount: number | null;

    @Column("tinyint", { name: "is_ll_to_cleaner_cover", nullable: true })
    isLlToCleanerCover: number | null;

    @Column("int", { name: "ll_to_cleaner_cover_premium", nullable: true })
    llToCleanerCoverPremium: number | null;

    @Column("tinyint", { name: "is_ll_to_conductor_cover", nullable: true })
    isLlToConductorCover: number | null;

    @Column("int", { name: "ll_to_conductor_cover_premium", nullable: true })
    llToConductorCoverPremium: number | null;

    @Column("varchar", { name: "tp_policy_number", nullable: true, length: 255 })
    tpPolicyNumber: string | null;

    @Column("int", { name: "tp_policy_insurer_id", nullable: true })
    tpPolicyInsurerId: number | null;

    @Column("tinyint", {
        name: "is_tppd_discount",
        nullable: true,
        default: () => "'0'",
    })
    isTppdDiscount: number | null;

    @Column("int", {
        name: "tppd_discount",
        nullable: true,
        default: () => "'0'",
    })
    tppdDiscount: number | null;

    @Column("tinyint", { name: "is_passenger_assist_cover", nullable: true })
    isPassengerAssistCover: number | null;

    @Column("int", { name: "passenger_assist_cover_premium", nullable: true })
    passengerAssistCoverPremium: number | null;

    @Column("int", { name: "ll_to_cleaner_cover", nullable: true })
    llToCleanerCover: number | null;

    @Column("int", { name: "ll_to_conductor_cover", nullable: true })
    llToConductorCover: number | null;

    @Column("int", { name: "ll_to_coolie_cover", nullable: true })
    llToCoolieCover: number | null;

    @Column("int", { name: "geographical_extension_tp_cover", nullable: true })
    geographicalExtensionTpCover: number | null;

    @Column("tinyint", {
        name: "is_payd",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isPayd: boolean | null;

    @Column("int", { name: "payd_discount", nullable: true })
    paydDiscount: number | null;

    @Column("float", { name: "platform_fee", nullable: true, precision: 12 })
    platformFee: number | null;

    @Column("float", { name: "platform_gst", nullable: true, precision: 12 })
    platformGst: number | null;

    @Column("float", {
        name: "final_premium_with_platform_fee",
        nullable: true,
        precision: 12,
    })
    finalPremiumWithPlatformFee: number | null;
}
