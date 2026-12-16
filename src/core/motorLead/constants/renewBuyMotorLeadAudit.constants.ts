export type RenewBuyAuditSourceType = "db" | "derived" | "constant" | "api";

export interface RenewBuyAuditFieldSource {
    tableName?: string;
    columnName?: string;
    sourceAlias?: string;
    expression?: string;
}

export interface RenewBuyAuditFieldConfig {
    fieldName: string;
    sourceType: RenewBuyAuditSourceType;
    sources?: RenewBuyAuditFieldSource[];
    description?: string;
    treatEmptyArrayAsMissing?: boolean;
}

const tr = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_ticket_insurance_ucd",
    columnName,
    sourceAlias,
});

const u = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_tickets",
    columnName,
    sourceAlias,
});

const vehicle = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_vehicle_detail_pre_booked",
    columnName,
    sourceAlias,
});

const carModel = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_cardekho_model",
    columnName,
    sourceAlias,
});

const carVersion = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_cardekho_version",
    columnName,
    sourceAlias,
});

const bikeVersion = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_bikedekho_version",
    columnName,
    sourceAlias,
});

const dealer = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_dealer_info",
    columnName,
    sourceAlias,
});

const onlineQuote = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_ins_online_quote_request",
    columnName,
    sourceAlias,
});

const offlineQuote = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_ins_offline_quote_request",
    columnName,
    sourceAlias,
});

const offlineProposal = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_ins_offline_proposal_data",
    columnName,
    sourceAlias,
});

const policyDetails = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_policy_details",
    columnName,
    sourceAlias,
});

const renewalDoc = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_ins_ucd_reupload_documents",
    columnName,
    sourceAlias,
});

const ticketFlags = (columnName: string, sourceAlias?: string): RenewBuyAuditFieldSource => ({
    tableName: "tbl_ticket_flags",
    columnName,
    sourceAlias,
});

export const RENEWBUY_MOTOR_LEAD_AUDIT_FIELDS: RenewBuyAuditFieldConfig[] = [
    {
        fieldName: "itms_ticket_id",
        sourceType: "db",
        sources: [tr("policy_id", "policyId")],
    },
    // {
    //     fieldName: "userid",
    //     sourceType: "db",
    //     sources: [tr("source_creator_id", "sourceCreatorId")],
    // },
    {
        fieldName: "mobile_number",
        sourceType: "db",
        sources: [u("mobile", "cusMobile")],
    },
    {
        fieldName: "customer_name",
        sourceType: "derived",
        sources: [u("first_name", "cusFirstName"), u("last_name", "cusLastName")],
        description: "Prepared as `${cusFirstName} ${cusLastName}` in PMS.",
    },
    {
        fieldName: "customer_email",
        sourceType: "db",
        sources: [u("email_id", "cusEmail")],
    },
    {
        fieldName: "registration_number",
        sourceType: "db",
        sources: [vehicle("registration_no", "registrationNo")],
    },
    {
        fieldName: "central_make_id",
        sourceType: "db",
        sources: [vehicle("make_id", "makeId")],
    },
    {
        fieldName: "central_model_id",
        sourceType: "derived",
        sources: [carModel("parent_id", "parentId"), vehicle("model_id", "modelId")],
        description: "Uses parentId when available, otherwise modelId.",
    },
    {
        fieldName: "central_make_name",
        sourceType: "derived",
        sources: [carVersion("make_name", "makeName"), bikeVersion("make_name", "makeName")],
    },
    {
        fieldName: "central_model_name",
        sourceType: "derived",
        sources: [carVersion("model_name", "modelName"), bikeVersion("model_name", "modelName")],
    },
    {
        fieldName: "central_version_name",
        sourceType: "derived",
        sources: [carVersion("varient_name", "varientName"), bikeVersion("variant_name", "varientName")],
    },
    {
        fieldName: "case_type",
        sourceType: "db",
        sources: [tr("case_type", "caseType")],
    },
    {
        fieldName: "manufacturing_date",
        sourceType: "derived",
        sources: [vehicle("manufacturing_date", "manufacturingDate")],
        description: "Formatted through utils.getDateStrValue in PMS.",
    },
    {
        fieldName: "manufacturing_year",
        sourceType: "derived",
        sources: [vehicle("manufacturing_date", "manufacturingDate")],
    },
    {
        fieldName: "registration_date",
        sourceType: "derived",
        sources: [vehicle("registration_date", "registrationDate")],
        description: "Formatted through utils.getDateStrValue in PMS.",
    },
    {
        fieldName: "registration_year",
        sourceType: "derived",
        sources: [vehicle("registration_date", "registrationDate")],
    },
    {
        fieldName: "vehicle_category",
        sourceType: "derived",
        sources: [vehicle("vehicle_type", "vehicleType")],
        description: "Mapped through PMS VEHICLE_NAME_ID_MAPR.",
    },
    {
        fieldName: "vehicle_sub_type",
        sourceType: "db",
        sources: [vehicle("vehicleSubType", "vehicleSubType")],
        description: "PMS sends vehicleSubType as vehicle_sub_type.",
    },
    {
        fieldName: "fuel_type",
        sourceType: "derived",
        sources: [vehicle("vehicle_type", "vehicleType"), carVersion("fuel_name", "fuelName")],
        description: "Bike leads are hard-coded as Petrol; other leads use fuelName.",
    },
    {
        fieldName: "cc",
        sourceType: "db",
        sources: [vehicle("engine_capacity", "engineCapacity")],
    },
    {
        fieldName: "make_model_name",
        sourceType: "db",
        sources: [vehicle("makeModelName", "makeModelName")],
    },
    {
        fieldName: "rto_code",
        sourceType: "derived",
        sources: [vehicle("registration_no", "registrationNo")],
        description: "Prepared with utils.changeRto in PMS.",
    },
    { fieldName: "rto_name", sourceType: "db", sources: [vehicle("rto", "rto")] },
    {
        fieldName: "rto_city_id",
        sourceType: "db",
        sources: [tr("car_city_id", "carCityId")],
    },
    {
        fieldName: "rto_city_name",
        sourceType: "db",
        sources: [tr("car_city_name", "carCityName")],
    },
    {
        fieldName: "previous_insurer_id",
        sourceType: "derived",
        sources: [
            offlineQuote("gibpl_insurer_id", "gibplInsurerId"),
            onlineQuote("gibpl_insurer_id", "gibplInsurerId"),
        ],
        description: "PMS CASE expression based on policyMedium.",
    },
    {
        fieldName: "previous_insurer_name",
        sourceType: "db",
        sources: [tr("company", "insuranceCompany")],
    },
    {
        fieldName: "pyp_year_claim_taken",
        sourceType: "constant",
        description: "PMS sends No.",
    },
    {
        fieldName: "prev_ncb_percent",
        sourceType: "derived",
        sources: [
            offlineQuote("ncb_given_on_new_policy", "ncbPercent"),
            onlineQuote("ncb_given_on_new_policy", "ncbPercent"),
        ],
        description: "PMS CASE expression based on policyMedium.",
    },
    {
        fieldName: "prev_idv",
        sourceType: "derived",
        sources: [offlineQuote("idv_offered", "idvOffered"), onlineQuote("idv_offered", "idvOffered")],
        description: "PMS CASE expression based on policyMedium.",
    },
    {
        fieldName: "prev_policy_type",
        sourceType: "derived",
        sources: [tr("policy_type", "policyType")],
        description: "PMS normalizes policyType before sending.",
    },
    {
        fieldName: "prev_premium",
        sourceType: "db",
        sources: [tr("premium", "premium")],
    },
    {
        fieldName: "lead_type",
        sourceType: "constant",
        description: "PMS sends Rollover.",
    },
    {
        fieldName: "medium",
        sourceType: "constant",
        description: "PMS sends ITMS.",
    },
    {
        fieldName: "is_renewal",
        sourceType: "constant",
        description: "PMS sends 1.",
    },
    {
        fieldName: "source",
        sourceType: "db",
        sources: [tr("policy_source", "policySource")],
    },
    {
        fieldName: "sub_source",
        sourceType: "db",
        sources: [tr("policy_sub_source", "policySubSource")],
    },
    {
        fieldName: "source_id",
        sourceType: "constant",
        description: "PMS sends 2.",
    },
    {
        fieldName: "sub_source_id",
        sourceType: "constant",
        description: "PMS sends 2.",
    },
    {
        fieldName: "lead_status",
        sourceType: "constant",
        description: "PMS sends 1.",
    },
    {
        fieldName: "sub_status",
        sourceType: "constant",
        description: "PMS sends 1.",
    },
    {
        fieldName: "lead_stage",
        sourceType: "constant",
        description: "PMS sends lead.",
    },
    {
        fieldName: "policy_exp_before_90_days",
        sourceType: "constant",
        description: "PMS sends -1.",
    },
    {
        fieldName: "gcdcode",
        sourceType: "db",
        sources: [dealer("dealer_gcd_id", "dealerGcdId")],
    },
    {
        fieldName: "dealer_id",
        sourceType: "db",
        sources: [tr("dealer_id", "dealerId")],
    },
    {
        fieldName: "dealer_city_id",
        sourceType: "db",
        sources: [dealer("city", "dealerCityId")],
    },
    {
        fieldName: "dealer_type",
        sourceType: "derived",
        sources: [dealer("dealer_type", "dealerType")],
        description: "PMS maps dealerType through Dealer_Types.",
    },
    {
        fieldName: "broker_name",
        sourceType: "db",
        sources: [tr("broker", "broker")],
    },
    {
        fieldName: "tp_policy_start_date",
        sourceType: "derived",
        sources: [tr("tp_policy_start_date", "tpPolicyStartDate")],
    },
    {
        fieldName: "tp_policy_end_date",
        sourceType: "derived",
        sources: [tr("tp_policy_end_date", "tpPolicyEndDate")],
    },
    {
        fieldName: "od_policy_start_date",
        sourceType: "derived",
        sources: [tr("od_policy_start_date", "odPolicyStartDate")],
    },
    {
        fieldName: "od_policy_end_date",
        sourceType: "derived",
        sources: [tr("od_policy_end_date", "odPolicyEndDate")],
    },
    // {
    //     fieldName: "tp_policy_insurer_id",
    //     sourceType: "derived",
    //     sources: [onlineQuote("tp_policy_insurer_id", "tpPolicyInsurerId")],
    //     description: "PMS sends blank for Offline policyMedium.",
    // },
    // {
    //     fieldName: "tp_policy_number",
    //     sourceType: "derived",
    //     sources: [onlineQuote("tp_policy_number", "tpPolicyNumber")],
    //     description: "PMS sends blank for Offline policyMedium.",
    // },
    {
        fieldName: "pre_selectedAddons",
        sourceType: "api",
        sources: [tr("policy_id", "policyId"), tr("policy_medium", "policyMedium")],
        description: "Prepared by PMS getMotorRenewalAddOns.",
    },
    {
        fieldName: "bitly_url",
        sourceType: "db",
        sources: [policyDetails("bitly_url", "bitlyUrl")],
    },
    {
        fieldName: "customer_type",
        sourceType: "derived",
        sources: [offlineProposal("owner_type", "ownerType")],
        description: "PMS maps ownerType 1 to I, otherwise O.",
    },
    {
        fieldName: "renewal_notice_file_name",
        sourceType: "db",
        sources: [renewalDoc("file_name", "renewalNoticeFileName")],
    },
    {
        fieldName: "filters",
        sourceType: "derived",
        sources: [tr("policy_type", "policyType")],
        description: "PMS JSON stringifies the normalized policyType.",
    },
    {
        fieldName: "policy_doc_link",
        sourceType: "db",
        sources: [tr("policy_doc_link", "policyDocLink")],
    },
    {
        fieldName: "user_uuid",
        sourceType: "db",
        sources: [u("user_uuid", "userUuid")],
    },
    {
        fieldName: "policy_medium",
        sourceType: "derived",
        sources: [tr("policy_medium", "policyMedium")],
        description: "PMS lowercases policyMedium and defaults to online.",
    },
    {
        fieldName: "customer_gender",
        sourceType: "db",
        sources: [offlineProposal("gender", "gender")],
    },
    {
        fieldName: "prev_policy_number",
        sourceType: "db",
        sources: [tr("policy_number", "policyNumber")],
    },
    {
        fieldName: "variant_id",
        sourceType: "db",
        sources: [vehicle("variant_id", "variantId")],
    },
    {
        fieldName: "isRbRequest",
        sourceType: "db",
        sources: [ticketFlags("is_rb_request", "isRbRequest")],
        description: "RenewBuy identifier from PMS.",
    },
];
