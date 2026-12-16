import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("policy_number_search", ["policyNumberSearch"], { unique: true })
@Index("tbl_ticket_insurance_ucd_broker_quote_id", ["brokerQuoteId"], {})
@Index("tbl_ticket_insurance_ucd_business_type", ["businessType"], {})
@Index("tbl_ticket_insurance_ucd_cid", ["cancelId"], {})
@Index("tbl_ticket_insurance_ucd_created", ["created"], {})
@Index("tbl_ticket_insurance_ucd_dealer_id", ["dealerId"], {})
@Index("tbl_ticket_insurance_ucd_hpropid", ["hashedProposalId"], {})
@Index("tbl_ticket_insurance_ucd_policy_id", ["policyId"], {})
@Index("tbl_ticket_insurance_ucd_policy_number", ["policyNumber"], {})
@Index("tbl_ticket_insurance_ucd_pre_booked_vehicle_id", ["preBookedVehicleId"], {})
@Index("tbl_ticket_insurance_ucd_p_search", ["policyNumberSearch"], {})
@Index("tbl_ticket_insurance_ucd_vehicle_id", ["vehicleId"], {})
@Index("ticket_id", ["ticketId"], {})
@Index("updated_timestamp", ["updatedTimestamp"], {})
@Index("retention_count", ["gibplRetentionCount"], {})
@Index("broker", ["broker"], {})
@Index("policy_start_date", ["policyStartDate"], {})
@Index("policy_end_date", ["policyEndDate"], {})
@Index("proposal_id", ["proposalId"], {})
@Index("policy_case_id", ["policyCaseId"], {})
@Index("modified", ["modified"], {})
@Index("pin_status", ["pinStatus"], {})
@Index("idx_pss_pm", ["policySubSource", "policyMedium"], {})
@Index("policy_request_date", ["policyRequestDate"], {})
@Index("dealer_id_search", ["dealerIdSearch"], {})
@Index("booking_date", ["bookingDate"], {})
@Index("policy_release_date", ["policyReleaseDate"], {})
@Index("middleware_id", ["middlewareId"], {})
@Index("idx_tp_policy_end_date", ["tpPolicyEndDate"], {})
@Index("idx_od_policy_end_date", ["odPolicyEndDate"], {})
@Entity("tbl_ticket_insurance_ucd", { schema: "itms_staging" })
export class TblTicketInsuranceUcd {
    @PrimaryGeneratedColumn({ type: "int", name: "id" })
    id: number;

    @Column("bigint", { name: "ticket_id" })
    ticketId: string;

    @Column("bigint", { name: "pre_policy_id", nullable: true })
    prePolicyId: string | null;

    @Column("bigint", { name: "policy_id", nullable: true })
    policyId: string | null;

    @Column("bigint", { name: "post_policy_id", nullable: true })
    postPolicyId: string | null;

    @Column("varchar", { name: "quotes_id", nullable: true, length: 255 })
    quotesId: string | null;

    @Column("int", { name: "vehicle_id", nullable: true })
    vehicleId: number | null;

    @Column("int", { name: "pre_booked_vehicle_id", nullable: true })
    preBookedVehicleId: number | null;

    @Column("int", { name: "car_id", default: () => "'0'" })
    carId: number;

    @Column("datetime", { name: "policy_request_date" })
    policyRequestDate: Date;

    @Column("varchar", { name: "policy_source", nullable: true, length: 100 })
    policySource: string | null;

    @Column("varchar", { name: "policy_sub_source", nullable: true, length: 25 })
    policySubSource: string | null;

    @Column("varchar", { name: "policy_medium", nullable: true, length: 100 })
    policyMedium: string | null;

    @Column("varchar", { name: "company", length: 255 })
    company: string;

    @Column("int", { name: "insurer_id", nullable: true })
    insurerId: number | null;

    @Column("varchar", { name: "broker", nullable: true, length: 255 })
    broker: string | null;

    @Column("varchar", { name: "type", nullable: true, length: 255 })
    type: string | null;

    @Column("varchar", { name: "case_type", nullable: true, length: 100 })
    caseType: string | null;

    @Column("int", { name: "case_type_id", nullable: true })
    caseTypeId: number | null;

    @Column("varchar", { name: "policy_type", nullable: true, length: 100 })
    policyType: string | null;

    @Column("varchar", { name: "payment_mode", nullable: true, length: 50 })
    paymentMode: string | null;

    @Column("varchar", { name: "payment_method", nullable: true, length: 50 })
    paymentMethod: string | null;

    @Column("varchar", { name: "breakin_id", nullable: true, length: 50 })
    breakinId: string | null;

    @Column("varchar", { name: "premium", nullable: true, length: 25 })
    premium: string | null;

    @Column("float", {
        name: "commissionable_premium",
        nullable: true,
        precision: 12,
    })
    commissionablePremium: number | null;

    @Column("varchar", { name: "channel_partner", nullable: true, length: 255 })
    channelPartner: string | null;

    @Column("varchar", {
        name: "channel_partner_city",
        nullable: true,
        length: 255,
    })
    channelPartnerCity: string | null;

    @Column("char", { name: "customer_uuid", length: 36 })
    customerUuid: string;

    @Column("tinyint", {
        name: "payment_pickup_status",
        width: 1,
        default: () => "'0'",
    })
    paymentPickupStatus: boolean;

    @Column("tinyint", {
        name: "payment_clearance_status",
        width: 1,
        default: () => "'0'",
    })
    paymentClearanceStatus: boolean;

    @Column("text", { name: "qcstatus", nullable: true })
    qcstatus: string | null;

    @Column("int", { name: "cancel_id", nullable: true })
    cancelId: number | null;

    @Column("datetime", { name: "cancel_date", nullable: true })
    cancelDate: Date | null;

    @Column("varchar", { name: "policy_number", nullable: true, length: 255 })
    policyNumber: string | null;

    @Column("varchar", {
        name: "temp_policy_number",
        nullable: true,
        length: 255,
    })
    tempPolicyNumber: string | null;

    @Column("varchar", {
        name: "temp_policy_number_file_path",
        nullable: true,
        length: 511,
    })
    tempPolicyNumberFilePath: string | null;

    @Column("varchar", { name: "cover_note_number", nullable: true, length: 45 })
    coverNoteNumber: string | null;

    @Column("int", { name: "policy_price", nullable: true })
    policyPrice: number | null;

    @Column("varchar", { name: "policy_doc_link", nullable: true, length: 255 })
    policyDocLink: string | null;

    @Column("tinyint", {
        name: "is_policy_doc_pushed",
        width: 1,
        default: () => "'0'",
    })
    isPolicyDocPushed: boolean;

    @Column("text", { name: "policy_purchase_statement", nullable: true })
    policyPurchaseStatement: string | null;

    @Column("text", { name: "inspection_report_link", nullable: true })
    inspectionReportLink: string | null;

    @Column("tinyint", {
        name: "is_inspection_report_pushed",
        width: 1,
        default: () => "'0'",
    })
    isInspectionReportPushed: boolean;

    @Column("datetime", { name: "inspection_expiry_date", nullable: true })
    inspectionExpiryDate: Date | null;

    @Column("datetime", { name: "booking_date", nullable: true })
    bookingDate: Date | null;

    @Column("datetime", { name: "policy_release_date", nullable: true })
    policyReleaseDate: Date | null;

    @Column("int", { name: "booked_By", nullable: true })
    bookedBy: number | null;

    @Column("datetime", { name: "cover_booking_date", nullable: true })
    coverBookingDate: Date | null;

    @Column("timestamp", {
        name: "modified",
        default: () => "'0000-00-00 00:00:00'",
    })
    modified: Date;

    @Column("datetime", { name: "created" })
    created: Date;

    @Column("datetime", { name: "cheque_pickup_date", nullable: true })
    chequePickupDate: Date | null;

    @Column("datetime", { name: "cheque_clearance_date", nullable: true })
    chequeClearanceDate: Date | null;

    @Column("datetime", { name: "payment_link_share_date", nullable: true })
    paymentLinkShareDate: Date | null;

    @Column("tinyint", {
        name: "is_financed",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isFinanced: boolean | null;

    @Column("varchar", { name: "financed_company", nullable: true, length: 300 })
    financedCompany: string | null;

    @Column("varchar", {
        name: "financed_company_code",
        nullable: true,
        length: 100,
    })
    financedCompanyCode: string | null;

    @Column("varchar", {
        name: "finance_company_city",
        nullable: true,
        length: 255,
    })
    financeCompanyCity: string | null;

    @Column("tinyint", {
        name: "is_updated_user",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isUpdatedUser: boolean | null;

    @Column("text", { name: "payment_link", nullable: true })
    paymentLink: string | null;

    @Column("datetime", { name: "payment_link_expiry_date", nullable: true })
    paymentLinkExpiryDate: Date | null;

    @Column("varchar", { name: "pin_number", nullable: true, length: 100 })
    pinNumber: string | null;

    @Column("varchar", { name: "pin_status", nullable: true, length: 10 })
    pinStatus: string | null;

    @Column("varchar", { name: "proposal_id", nullable: true, length: 200 })
    proposalId: string | null;

    @Column("varchar", {
        name: "hashed_proposal_id",
        nullable: true,
        length: 200,
    })
    hashedProposalId: string | null;

    @Column("varchar", {
        name: "insurer_proposal_id",
        nullable: true,
        length: 100,
    })
    insurerProposalId: string | null;

    @Column("tinyint", {
        name: "is_payment_initiated",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isPaymentInitiated: boolean | null;

    @Column("datetime", { name: "payment_initiated_time", nullable: true })
    paymentInitiatedTime: Date | null;

    @Column("varchar", { name: "policy_case_id", nullable: true, length: 100 })
    policyCaseId: string | null;

    @Column("varchar", { name: "broker_quote_id", nullable: true, length: 30 })
    brokerQuoteId: string | null;

    @Column("int", { name: "plan_id", nullable: true })
    planId: number | null;

    @Column("varchar", { name: "plan_name", nullable: true, length: 255 })
    planName: string | null;

    @Column("varchar", { name: "otp", nullable: true, length: 10 })
    otp: string | null;

    @Column("tinyint", {
        name: "is_correspondence_address_same",
        nullable: true,
        width: 1,
    })
    isCorrespondenceAddressSame: boolean | null;

    @Column("datetime", { name: "inspect_preferred_date1", nullable: true })
    inspectPreferredDate1: Date | null;

    @Column("varchar", {
        name: "inspect_preferred_time1",
        nullable: true,
        length: 50,
    })
    inspectPreferredTime1: string | null;

    @Column("datetime", { name: "inspect_preferred_date2", nullable: true })
    inspectPreferredDate2: Date | null;

    @Column("varchar", {
        name: "inspect_preferred_time2",
        nullable: true,
        length: 50,
    })
    inspectPreferredTime2: string | null;

    @Column("datetime", { name: "inspect_inspection_date", nullable: true })
    inspectInspectionDate: Date | null;

    @Column("datetime", { name: "inspect_schedule_date", nullable: true })
    inspectScheduleDate: Date | null;

    @Column("text", { name: "inspect_inspection_address", nullable: true })
    inspectInspectionAddress: string | null;

    @Column("int", { name: "inspect_state", nullable: true })
    inspectState: number | null;

    @Column("int", { name: "inspect_city", nullable: true })
    inspectCity: number | null;

    @Column("int", { name: "inspect_pincode", nullable: true })
    inspectPincode: number | null;

    @Column("varchar", {
        name: "inspect_inspection_agency",
        nullable: true,
        length: 100,
    })
    inspectInspectionAgency: string | null;

    @Column("int", { name: "inspect_inspection_agency_id", nullable: true })
    inspectInspectionAgencyId: number | null;

    @Column("varchar", {
        name: "inspect_inspection_id",
        nullable: true,
        length: 50,
    })
    inspectInspectionId: string | null;

    @Column("datetime", { name: "inspect_expiry_date", nullable: true })
    inspectExpiryDate: Date | null;

    @Column("varchar", {
        name: "inspect_contact_number",
        nullable: true,
        length: 15,
    })
    inspectContactNumber: string | null;

    @Column("tinyint", {
        name: "is_not_time_slot",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isNotTimeSlot: boolean | null;

    @Column("tinyint", {
        name: "is_docs_verified",
        width: 1,
        default: () => "'0'",
    })
    isDocsVerified: boolean;

    @Column("datetime", { name: "qc_done_time", nullable: true })
    qcDoneTime: Date | null;

    @Column("datetime", { name: "last_document_update_date", nullable: true })
    lastDocumentUpdateDate: Date | null;

    @Column("varchar", { name: "customer_gst_in", nullable: true, length: 30 })
    customerGstIn: string | null;

    @Column("varchar", {
        name: "constitution_of_business",
        nullable: true,
        length: 100,
    })
    constitutionOfBusiness: string | null;

    @Column("varchar", {
        name: "gst_registration_status",
        nullable: true,
        length: 100,
    })
    gstRegistrationStatus: string | null;

    @Column("tinyint", {
        name: "is_submit_document",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isSubmitDocument: boolean | null;

    @Column("int", { name: "car_city_id", nullable: true })
    carCityId: number | null;

    @Column("int", { name: "car_central_city_id", nullable: true })
    carCentralCityId: number | null;

    @Column("int", { name: "car_central_state_id", nullable: true })
    carCentralStateId: number | null;

    @Column("varchar", { name: "car_city_name", nullable: true, length: 255 })
    carCityName: string | null;

    @Column("int", { name: "car_pincode", nullable: true })
    carPincode: number | null;

    @Column("text", { name: "car_address", nullable: true })
    carAddress: string | null;

    @Column("text", { name: "car_address_2", nullable: true })
    carAddress_2: string | null;

    @Column("text", { name: "car_address_3", nullable: true })
    carAddress_3: string | null;

    @Column("varchar", { name: "pre_policy_number", nullable: true, length: 50 })
    prePolicyNumber: string | null;

    @Column("varchar", {
        name: "partner_portal_token",
        nullable: true,
        length: 250,
    })
    partnerPortalToken: string | null;

    @Column("int", { name: "dealer_id", nullable: true })
    dealerId: number | null;

    @Column("int", { name: "ref_dealer_id", nullable: true })
    refDealerId: number | null;

    @Column("int", {
        name: "dealer_id_search",
        nullable: true,
        default: () => "'-1'",
    })
    dealerIdSearch: number | null;

    @Column("int", { name: "business_type", nullable: true })
    businessType: number | null;

    @Column("text", { name: "device_info", nullable: true })
    deviceInfo: string | null;

    @Column("int", {
        name: "no_of_days_start_policy",
        nullable: true,
        default: () => "'0'",
    })
    noOfDaysStartPolicy: number | null;

    @Column("tinyint", { name: "is_push", nullable: true, default: () => "'0'" })
    isPush: number | null;

    @Column("datetime", { name: "payment_link_generated_date", nullable: true })
    paymentLinkGeneratedDate: Date | null;

    @Column("datetime", { name: "endorsement_date", nullable: true })
    endorsementDate: Date | null;

    @Column("datetime", { name: "policy_start_date", nullable: true })
    policyStartDate: Date | null;

    @Column("datetime", { name: "policy_end_date", nullable: true })
    policyEndDate: Date | null;

    @Column("datetime", { name: "tp_policy_start_date", nullable: true })
    tpPolicyStartDate: Date | null;

    @Column("datetime", { name: "tp_policy_end_date", nullable: true })
    tpPolicyEndDate: Date | null;

    @Column("datetime", { name: "od_policy_start_date", nullable: true })
    odPolicyStartDate: Date | null;

    @Column("datetime", { name: "od_policy_end_date", nullable: true })
    odPolicyEndDate: Date | null;

    @Column("varchar", {
        name: "cover_note_doc_link",
        nullable: true,
        length: 255,
    })
    coverNoteDocLink: string | null;

    @Column("tinyint", {
        name: "is_agency_doc",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isAgencyDoc: boolean | null;

    @Column("varchar", {
        name: "insurer_branch_location",
        nullable: true,
        length: 50,
    })
    insurerBranchLocation: string | null;

    @Column("tinyint", {
        name: "is_gcloud_punch",
        nullable: true,
        width: 1,
        default: () => "'1'",
    })
    isGcloudPunch: boolean | null;

    @Column("tinyint", {
        name: "is_gcloud_booked",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isGcloudBooked: boolean | null;

    @Column("varchar", { name: "policy_doc_s3_key", nullable: true, length: 255 })
    policyDocS3Key: string | null;

    @Column("varchar", {
        name: "inspection_doc_s3_key",
        nullable: true,
        length: 255,
    })
    inspectionDocS3Key: string | null;

    @Column("int", { name: "payment_expire_flag", nullable: true })
    paymentExpireFlag: number | null;

    @Column("varchar", { name: "cover_note_s3_key", nullable: true, length: 255 })
    coverNoteS3Key: string | null;

    @Column("varchar", { name: "temp_csv_s3_key", nullable: true, length: 511 })
    tempCsvS3Key: string | null;

    @Column("tinyint", {
        name: "is_invalid_policy_doc",
        nullable: true,
        width: 1,
    })
    isInvalidPolicyDoc: boolean | null;

    @Column("tinyint", { name: "is_invalid_ins_doc", nullable: true, width: 1 })
    isInvalidInsDoc: boolean | null;

    @Column("tinyint", { name: "is_invalid_cover_doc", nullable: true, width: 1 })
    isInvalidCoverDoc: boolean | null;

    @Column("varchar", { name: "inserted_lead_id", nullable: true, length: 45 })
    insertedLeadId: string | null;

    @Column("tinyint", { name: "qc_bypass", nullable: true, width: 1 })
    qcBypass: boolean | null;

    @Column("int", {
        name: "renewal_count",
        nullable: true,
        default: () => "'0'",
    })
    renewalCount: number | null;

    @Column("tinyint", { name: "is_renewal", nullable: true, width: 1 })
    isRenewal: boolean | null;

    @Column("tinyint", {
        name: "show_renewal_breakup",
        nullable: true,
        width: 1,
        default: () => "'1'",
    })
    showRenewalBreakup: boolean | null;

    @Column("int", { name: "gibpl_retention_count", nullable: true })
    gibplRetentionCount: number | null;

    @Column("tinyint", {
        name: "update_pos_data_status",
        nullable: true,
        width: 1,
    })
    updatePosDataStatus: boolean | null;

    @Column("tinyint", {
        name: "is_self_inspected",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isSelfInspected: boolean | null;

    @Column("varchar", {
        name: "self_inspection_link",
        nullable: true,
        length: 500,
    })
    selfInspectionLink: string | null;

    @Column("datetime", {
        name: "self_inspection_link_expiry_date",
        nullable: true,
    })
    selfInspectionLinkExpiryDate: Date | null;

    @Column("datetime", { name: "self_inspection_date", nullable: true })
    selfInspectionDate: Date | null;

    @Column("varchar", {
        name: "archive_policy_doc",
        nullable: true,
        length: 255,
    })
    archivePolicyDoc: string | null;

    @Column("int", { name: "source_creator_id", nullable: true })
    sourceCreatorId: number | null;

    @Column("varchar", {
        name: "source_creator_role",
        nullable: true,
        length: 10,
    })
    sourceCreatorRole: string | null;

    @Column("tinyint", {
        name: "is_cheque_doc_receipt_verified",
        width: 1,
        default: () => "'0'",
    })
    isChequeDocReceiptVerified: boolean;

    @Column("tinyint", {
        name: "is_data_pushed_third_party",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    isDataPushedThirdParty: boolean | null;

    @Column("int", { name: "sfa_user_id", nullable: true })
    sfaUserId: number | null;

    @Column("varchar", {
        name: "cash_deposite_slip_number",
        nullable: true,
        length: 255,
    })
    cashDepositeSlipNumber: string | null;

    @Column("tinyint", {
        name: "add_lead_to_lms",
        nullable: true,
        width: 1,
        default: () => "'0'",
    })
    addLeadToLms: boolean | null;

    @Column("tinyint", { name: "claim_reported", nullable: true, width: 1 })
    claimReported: boolean | null;

    @Column("tinyint", { name: "claim_type", nullable: true, width: 1 })
    claimType: boolean | null;

    @Column("tinyint", { name: "claim_intensity", nullable: true, width: 1 })
    claimIntensity: boolean | null;

    @Column("varchar", {
        name: "policy_number_search",
        nullable: true,
        unique: true,
        length: 255,
    })
    policyNumberSearch: string | null;

    @Column("bigint", { name: "inspector_number", nullable: true })
    inspectorNumber: string | null;

    @Column("varchar", { name: "inspector_name", nullable: true, length: 255 })
    inspectorName: string | null;

    @Column("int", { name: "inspection_agency_id", nullable: true })
    inspectionAgencyId: number | null;

    @Column("varchar", {
        name: "endorsement_receipt_link",
        nullable: true,
        length: 255,
    })
    endorsementReceiptLink: string | null;

    @Column("varchar", { name: "middleware_id", nullable: true, length: 255 })
    middlewareId: string | null;

    @Column("bigint", { name: "updated_timestamp", nullable: true })
    updatedTimestamp: string | null;

    @Column("int", {
        name: "is_push_auto_db",
        nullable: true,
        comment: "1 => pushed to autodb, 2 => book to cancel, 3 => error",
    })
    isPushAutoDb: number | null;

    @Column("int", {
        name: "dealer_region_id",
        nullable: true,
        default: () => "'0'",
    })
    dealerRegionId: number | null;

    @Column("varchar", { name: "aaa_case_id", nullable: true, length: 255 })
    aaaCaseId: string | null;

    @Column("bigint", { name: "send_proposal_after", nullable: true })
    sendProposalAfter: string | null;

    @Column("tinyint", { name: "send_proposal", nullable: true })
    sendProposal: number | null;

    @Column("varchar", { name: "unique_policy_key", nullable: true, length: 255 })
    uniquePolicyKey: string | null;

    @Column("varchar", {
        name: "platform_Fee_Invoice_docId",
        nullable: true,
        length: 255,
    })
    platformFeeInvoiceDocId: string | null;
}
