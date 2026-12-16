export type RenewBuyHealthAuditSourceType = "db" | "derived" | "constant" | "api" | "request";

export interface RenewBuyHealthAuditFieldSource {
    tableName?: string;
    columnName?: string;
    sourceAlias?: string;
    expression?: string;
}

export interface RenewBuyHealthAuditFieldConfig {
    fieldPath: string;
    sourceType: RenewBuyHealthAuditSourceType;
    sources?: RenewBuyHealthAuditFieldSource[];
    description?: string;
    allowEmptyValue?: boolean;
    treatEmptyArrayAsMissing?: boolean;
    treatEmptyObjectAsMissing?: boolean;
}

const hv = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_ins_health_visits",
    columnName,
    sourceAlias,
});

const t = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_tickets",
    columnName,
    sourceAlias,
});

const hvp = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_ins_health_visit_proposer",
    columnName,
    sourceAlias,
});

const hvc = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_ins_health_visit_communication",
    columnName,
    sourceAlias,
});

const hp = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_ins_health_policy_detail",
    columnName,
    sourceAlias,
});

const hpd = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_ins_health_visit_payment_details",
    columnName,
    sourceAlias,
});

const dealer = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_dealer_info",
    columnName,
    sourceAlias,
});

const renewalDoc = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_ins_ucd_reupload_documents",
    columnName,
    sourceAlias,
});

const ticketFlags = (columnName: string, sourceAlias?: string): RenewBuyHealthAuditFieldSource => ({
    tableName: "tbl_ticket_flags",
    columnName,
    sourceAlias,
});

export const RENEWBUY_HEALTH_LEAD_AUDIT_FIELDS: RenewBuyHealthAuditFieldConfig[] = [
    { fieldPath: "visit_id", sourceType: "db", sources: [hv("visit_id", "hv_visit_id")] },
    { fieldPath: "account_uuid", sourceType: "db", sources: [hv("customer_id", "hv_customer_id")] },
    { fieldPath: "itms_ticket_id", sourceType: "db", sources: [hv("ticket_id", "hv_ticket_id")] },
    {
        fieldPath: "renewal_doc_url_present",
        sourceType: "derived",
        sources: [renewalDoc("doc_type", "renewalDocType"), renewalDoc("file_name", "renewalNoticeFileName")],
    },
    { fieldPath: "bitly_url", sourceType: "db", sources: [hp("bitly_url", "hp_bitly_url")] },
    { fieldPath: "creationData.isDialer", sourceType: "request" },
    { fieldPath: "creationData.source", sourceType: "db", sources: [hv("source", "hv_source")] },
    { fieldPath: "creationData.sub_source", sourceType: "db", sources: [hv("sub_source", "hv_sub_source")] },
    { fieldPath: "creationData.medium", sourceType: "constant", description: "PMS sends SUB_SOURCE_ITMS." },
    { fieldPath: "creationData.health_first_name", sourceType: "db", sources: [t("first_name", "proposer_first_name")] },
    { fieldPath: "creationData.gender", sourceType: "db", sources: [hv("max_gender", "max_gender")] },
    { fieldPath: "creationData.agent_id", sourceType: "db", sources: [hv("source_creator_id", "hv_source_creator_id")] },
    { fieldPath: "creationData.dealer_id", sourceType: "db", sources: [dealer("dealer_id", "del_dealer_id")] },
    { fieldPath: "creationData.dealer_name", sourceType: "db", sources: [dealer("dealer_org", "del_dealer_org")] },
    { fieldPath: "creationData.dealer_city", sourceType: "db", sources: [dealer("city", "dealerCity")] },
    { fieldPath: "creationData.parent_id", sourceType: "constant", description: "PMS sends 0." },
    { fieldPath: "creationData.ip_address", sourceType: "db", sources: [hv("ip_address", "hv_ip_address")] },
    { fieldPath: "creationData.city_name", sourceType: "db", sources: [hvc("city", "hvc_city")] },
    { fieldPath: "creationData.state_id", sourceType: "db", sources: [hvc("state_id", "hvc_state_id")] },
    {
        fieldPath: "member_details",
        sourceType: "api",
        sources: [hv("ticket_id", "hv_ticket_id")],
        description: "Prepared by PMS getRenewalInsuredMembers.",
        treatEmptyObjectAsMissing: true,
    },
    { fieldPath: "visit_details.insured_type", sourceType: "db", sources: [hv("insured_type", "hv_insured_type")] },
    { fieldPath: "visit_details.max_gender", sourceType: "db", sources: [hv("max_gender", "max_gender")] },
    { fieldPath: "visit_details.max_age", sourceType: "db", sources: [hv("max_age", "max_age")] },
    { fieldPath: "visit_details.dob", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "visit_details.insured_member", sourceType: "db", sources: [hv("members", "hv_members")] },
    { fieldPath: "visit_details.members", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "visit_details.max_age_child", sourceType: "db", sources: [hv("max_age_child", "hv_max_age_child")] },
    {
        fieldPath: "visit_details.plan_type",
        sourceType: "derived",
        sources: [hv("plan_type", "hv_plan_type")],
        description: "PMS normalizes plan type before sending.",
    },
    { fieldPath: "selected_quotes.case_id", sourceType: "db", sources: [hv("policy_case_id", "hv_policy_case_id")] },
    {
        fieldPath: "selected_quotes.insurer_logo",
        sourceType: "api",
        sources: [hv("insurer_id", "hv_insurer_id")],
        description: "Prepared from PMS insurer master list.",
    },
    { fieldPath: "selected_quotes.premium_id", sourceType: "constant", description: "PMS sends blank." },
    {
        fieldPath: "selected_quotes.policy_premium",
        sourceType: "db",
        sources: [hv("premium_amount", "order_orderAmount")],
    },
    { fieldPath: "selected_quotes.deductible", sourceType: "db", sources: [hv("deductible", "hv_deductible")] },
    { fieldPath: "selected_quotes.term_condition", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "selected_quotes.combo_si_details", sourceType: "constant", description: "PMS sends empty array." },
    { fieldPath: "selected_quotes.top_up_premium", sourceType: "constant", description: "PMS sends empty array." },
    { fieldPath: "selected_quotes.base_plan_premium", sourceType: "constant", description: "PMS sends empty array." },
    { fieldPath: "questions", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "question_answer", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "nominee_details.name", sourceType: "db", sources: [hvp("nominee_name", "nominee_name")] },
    { fieldPath: "nominee_details.mobile", sourceType: "db", sources: [hvp("nominee_mobile", "nominee_mobile")] },
    { fieldPath: "nominee_details.age", sourceType: "db", sources: [hvp("nominee_age", "nominee_dob")] },
    { fieldPath: "nominee_details.dob", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "nominee_details.address", sourceType: "constant", description: "PMS sends blank." },
    {
        fieldPath: "nominee_details.relationship_text",
        sourceType: "db",
        sources: [hvp("nominee_relationship", "nominee_relationship")],
    },
    {
        fieldPath: "nominee_details.relationship",
        sourceType: "db",
        sources: [hvp("nominee_relationship", "nominee_relationship")],
    },
    { fieldPath: "proposer_details.proposer_type", sourceType: "constant", description: "PMS sends 1." },
    { fieldPath: "proposer_details.title", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.first_name", sourceType: "db", sources: [t("first_name", "proposer_first_name")] },
    { fieldPath: "proposer_details.last_name", sourceType: "db", sources: [t("last_name", "proposer_last_name")] },
    {
        fieldPath: "proposer_details.full_name",
        sourceType: "derived",
        sources: [t("first_name", "proposer_first_name"), t("last_name", "proposer_last_name")],
    },
    { fieldPath: "proposer_details.gender", sourceType: "db", sources: [hv("max_gender", "max_gender")] },
    { fieldPath: "proposer_details.mobile", sourceType: "db", sources: [t("mobile", "proposer_mobile")] },
    { fieldPath: "proposer_details.email", sourceType: "db", sources: [t("email_id", "t_email_id")] },
    { fieldPath: "proposer_details.dob", sourceType: "db", sources: [hvp("dob", "proposer_dob")] },
    { fieldPath: "proposer_details.age", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.occupation", sourceType: "db", sources: [hvp("occupation", "proposer_occupation")] },
    { fieldPath: "proposer_details.occupation_id", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.pan_number", sourceType: "db", sources: [hvp("pan_number", "hvp_pan_number")] },
    {
        fieldPath: "proposer_details.annual_income",
        sourceType: "db",
        sources: [hvp("annual_income", "hvp_annual_income")],
    },
    {
        fieldPath: "proposer_details.aadhaar_number",
        sourceType: "db",
        sources: [hvp("aadhar_number", "hvp_aadhar_number")],
    },
    {
        fieldPath: "proposer_details.marital_status",
        sourceType: "db",
        sources: [hvp("marital_status", "proposer_marital_status")],
    },
    {
        fieldPath: "proposer_details.qualification",
        sourceType: "db",
        sources: [hvp("qualification", "proposer_qualification")],
    },
    { fieldPath: "proposer_details.qualification_code", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.gst_number", sourceType: "db", sources: [hvp("gst_number", "hvp_gst_number")] },
    { fieldPath: "proposer_details.relationship", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.relationship_id", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.weight", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.height_feet", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.height_inch", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.politically_exposed", sourceType: "constant", description: "PMS sends 0." },
    { fieldPath: "proposer_details.tnc_paperless", sourceType: "constant", description: "PMS sends 0." },
    { fieldPath: "proposer_details.eia_type", sourceType: "constant", description: "PMS sends 0." },
    { fieldPath: "proposer_details.eia_number", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "proposer_details.eia_value", sourceType: "constant", description: "PMS sends 0." },
    { fieldPath: "payment.payment_link", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "payment.payment_expiry", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "payment.ref_id", sourceType: "constant", description: "PMS sends blank." },
    {
        fieldPath: "policy_details.proposer_number",
        sourceType: "derived",
        sources: [hp("proposer_number", "proposerNumber"), hv("ticket_id", "hv_ticket_id")],
        description: "Direct policy detail value, or combi policy details helper response.",
    },
    {
        fieldPath: "policy_details.policy_term",
        sourceType: "derived",
        sources: [hv("policy_term", "policyTerm"), hv("plan_type", "hv_plan_type")],
    },
    { fieldPath: "policy_details.policy_issue_date", sourceType: "db", sources: [hv("policy_issue_date", "policyIssueDate")] },
    { fieldPath: "policy_details.policy_start_date", sourceType: "db", sources: [hv("policy_start_date", "policyStartDate")] },
    { fieldPath: "policy_details.policy_end_date", sourceType: "db", sources: [hv("policy_end_date", "policyEndDate")] },
    {
        fieldPath: "policy_details.file_name",
        sourceType: "derived",
        sources: [hp("doc_path", "docPath"), hv("ticket_id", "hv_ticket_id")],
        description: "Direct policy detail value, or combi policy details helper response.",
    },
    { fieldPath: "policy_details.policy_booking_date", sourceType: "db", sources: [hv("booking_date", "bookingDate")] },
    {
        fieldPath: "policy_details.previous_policy_no",
        sourceType: "db",
        sources: [hv("previous_policy_no", "hv_previous_policy_no")],
    },
    {
        fieldPath: "policy_details.first_start_date",
        sourceType: "derived",
        sources: [
            hv("first_policy_start_date", "firstPolicyStartDate"),
            hv("previous_policy_no", "hv_previous_policy_no"),
            hv("policy_start_date", "policyStartDate"),
        ],
    },
    { fieldPath: "communication_details.address_1", sourceType: "db", sources: [hvc("address", "hvc_address")] },
    { fieldPath: "communication_details.address_2", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "communication_details.pincode", sourceType: "db", sources: [hvc("pincode", "hvc_pincode")] },
    { fieldPath: "communication_details.area", sourceType: "db", sources: [hvc("area", "hvc_area")] },
    { fieldPath: "communication_details.area_code", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "communication_details.city_id", sourceType: "db", sources: [hvc("city_id", "hvc_city_id")] },
    { fieldPath: "communication_details.city", sourceType: "db", sources: [hvc("city", "hvc_city")] },
    { fieldPath: "communication_details.state", sourceType: "db", sources: [hvc("state", "hvc_state")] },
    { fieldPath: "order.total_amount", sourceType: "db", sources: [hv("total_amount", "order_totalAmount")] },
    { fieldPath: "order.quote_amount", sourceType: "db", sources: [hv("total_amount", "order_totalAmount")] },
    { fieldPath: "order.payment_status", sourceType: "constant", description: "PMS sends true." },
    { fieldPath: "order.payment_mode", sourceType: "db", sources: [hv("payment_mode", "order_paymentMode")] },
    { fieldPath: "order.is_port", sourceType: "constant", description: "PMS sends false." },
    { fieldPath: "order.order_amount", sourceType: "db", sources: [hv("premium_amount", "order_orderAmount")] },
    { fieldPath: "order.tax", sourceType: "db", sources: [hv("tax", "order_tax")] },
    { fieldPath: "order.tax_type", sourceType: "constant", description: "PMS sends RENEWAL_GST." },
    { fieldPath: "order.order_details.1.insured_id", sourceType: "db", sources: [hv("insurer_id", "hv_insurer_id")] },
    { fieldPath: "order.order_details.1.insurer_name", sourceType: "db", sources: [hv("insurer_name", "oem")] },
    {
        fieldPath: "order.order_details.1.insurer_slug",
        sourceType: "api",
        sources: [hv("insurer_id", "hv_insurer_id")],
        description: "Prepared from PMS insurer master list.",
    },
    { fieldPath: "order.order_details.1.plan", sourceType: "db", sources: [hv("plan_name", "plan")] },
    { fieldPath: "order.order_details.1.plan_slug", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "order.order_details.1.plan_id", sourceType: "db", sources: [hv("plan_id", "hv_plan_id")] },
    {
        fieldPath: "order.order_details.1.type",
        sourceType: "derived",
        sources: [hv("plan_type", "hv_plan_type")],
        description: "PMS normalizes plan type before sending.",
    },
    { fieldPath: "order.order_details.1.is_canceled", sourceType: "constant", description: "PMS sends false." },
    {
        fieldPath: "order.order_details.1.transaction_no",
        sourceType: "db",
        sources: [hpd("transaction_id", "order_transactionNo")],
    },
    { fieldPath: "order.order_details.1.payment_status", sourceType: "constant", description: "PMS sends true." },
    { fieldPath: "order.order_details.1.total_amount", sourceType: "db", sources: [hv("total_amount", "order_totalAmount")] },
    { fieldPath: "order.order_details.1.quote_amount", sourceType: "db", sources: [hv("total_amount", "order_totalAmount")] },
    { fieldPath: "order.order_details.1.order_amount", sourceType: "db", sources: [hv("premium_amount", "order_orderAmount")] },
    { fieldPath: "order.order_details.1.tax", sourceType: "db", sources: [hv("tax", "order_tax")] },
    { fieldPath: "order.order_details.1.policy_issued", sourceType: "constant", description: "PMS sends true." },
    {
        fieldPath: "order.order_details.1.policy_term",
        sourceType: "derived",
        sources: [hv("policy_term", "policyTerm"), hv("plan_type", "hv_plan_type")],
    },
    {
        fieldPath: "order.order_details.1.sum_insured",
        sourceType: "derived",
        sources: [hv("sum_assured", "hv_sum_assured")],
        description: "PMS parses sumAssured as integer.",
    },
    {
        fieldPath: "order.order_details.1.sum_insured_title",
        sourceType: "derived",
        sources: [hv("sum_assured", "hv_sum_assured")],
        description: "Prepared through PMS amountInWords.",
    },
    { fieldPath: "order.order_details.1.deductible", sourceType: "db", sources: [hv("deductible", "hv_deductible")] },
    {
        fieldPath: "order.order_details.1.proposer_number",
        sourceType: "derived",
        sources: [hp("proposer_number", "proposerNumber"), hv("ticket_id", "hv_ticket_id")],
    },
    { fieldPath: "order.order_details.1.payment_stage", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "order.order_details.1.base_product_id", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "order.order_details.1.payment_params", sourceType: "constant", description: "PMS sends empty array." },
    { fieldPath: "order.order_details.1.uw_decision", sourceType: "constant", description: "PMS sends blank." },
    { fieldPath: "order.order_details.1.uw_decision_message", sourceType: "constant", description: "PMS sends blank." },
    {
        fieldPath: "order.order_details.1.medical_status",
        sourceType: "derived",
        sources: [hv("case_type", "medicalStatus")],
        description: "PMS maps medicalStatus === 1 to true.",
    },
    {
        fieldPath: "order.order_details.1.policy_number",
        sourceType: "derived",
        sources: [hp("policy_number", "policyNumber"), hv("ticket_id", "hv_ticket_id")],
        description: "Direct policy detail value, or combi policy details helper response.",
    },
    {
        fieldPath: "order.order_details.1.transaction_time_stamp",
        sourceType: "db",
        sources: [hpd("transaction_datetime", "paymentDate")],
    },
    {
        fieldPath: "isRbRequest",
        sourceType: "db",
        sources: [ticketFlags("is_rb_request", "isRbRequest")],
        description: "RenewBuy identifier from PMS.",
    },
];
