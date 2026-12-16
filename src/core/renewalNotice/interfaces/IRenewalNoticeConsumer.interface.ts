export interface IRenewalNoticeConsumedData {
    insurerRenewalPolicyDetails: InsurerRenewalPolicyDetails;
    renewalPolicyDetails: IRenewalPolicyDetails;
    renewalNoticePdfDocumentId: string;
}

export interface InsurerRenewalPolicyDetails {
    renewal_month: string;
    policy_number: string;
    agent_name: null;
    insured_name: string;
    renewal_date: string;
    final_premium: string;
    final_premium_with_addons: number;
    vertical: string;
    category: null;
    city: null;
    il_location: null;
    area: string;
    status: string;
    vehicle_model: string;
    covernote_number: string;
    current_ncb: string;
    total_no_claims: string;
    idv: string;
    lost_to_company: string;
    original_agent: null;
    original_type: null;
    hypothecation: null;
    vehicle_make: string;
    engine_no: string;
    chassis_no: string;
    registration_no: string;
    deal_no: string;
    year_of_manufacturing: null;
    retention_type: null;
    od_renewal: null;
    state: string;
    im_id: null;
    license_no: string;
    basic_premium: null;
    zerp_dep_plan: null;
    zero_dep_val: null;
    od_premium: null;
    total_od_premium: null;
    bifuel_kit_cng_lpg_premium: null;
    anti_theft_discount: null;
    claims: null;
    current_ncb1: string;
    basic_premium_tppd: null;
    cng_tp: null;
    pa_cover: null;
    pa_unname_passenger: null;
    legal_liab_paid_driver: null;
    total_lib_premium: null;
    net_package_premium: null;
    service_tax: null;
    rto_location: null;
    ex_showroom_price: null;
    no_of_claims: null;
    od_discount: number;
    voluntary_deductible: null;
    pa_for_insured_named_passenger: null;
    consumables_premium: null;
    return_to_invoice_premium: null;
    road_charges: null;
    named_pa_cover_premium: null;
    engine_protect_plus: null;
    tyre_protect: null;
    road_side_assistance: null;
    key_protect_premium: null;
    loss_of_personal_premium: null;
    gst: null;
    claim_amount: null;
    bitly_link: string;
}

export interface IRenewalPolicyDetails {
    insurerId: number;
    vehicleType: string;
    manufactureYear: string;
    registrationNo: string;
    policyNo: string;
    engineNo: string;
    chassisNo: string;
    premiumDetails: PremiumDetails;
    renewalDate: Date;
    dealNo: string;
    bitlyLink: string;
}

export interface PremiumDetails {
    totalOdPremium: number;
    totalTpPremium: number;
    serviceTax: number;
    finalPremium: string;
}
