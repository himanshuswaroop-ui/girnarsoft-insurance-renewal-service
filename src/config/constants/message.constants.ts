export class MessageConstants {
    public static readonly SOMETHING_WENT_WRONG = "Something Went Wrong.";
    public static readonly THIRD_PARTY_SERVICE_TIMEOUT = "Third party service timed out";
    public static readonly PLAN_INSURER_MISSING = "plan_id / insurer_slug is Invalid";
    public static readonly AGENCY_LEAD = "Agency Lead hence not pushed to LMS";
    public static readonly PI_INFO_MISSING = "Invalid or empty mobile/email ";
    public static readonly INVALID_PLAN_INSURER_ID = "Invalid or empty insurer Id/plan Id";
    public static readonly LMW_LEAD_CREATION_FAILED = "LMW Lead Creation Failed.";
    public static readonly LMS_LEAD_CREATION_FAILED = "LMS Lead Creation Failed.";
    public static readonly INVALID_LEAD_DATA = "Lead data is empty or invalid.";
    public static readonly PREVIOUS_DATA_NOT_FOUND_LMW = "Previous Lead Data Not Found on LMW";
    public static readonly DUPLICATE_LEAD_ON_LMW = "Duplicate lead on LMW";
    public static readonly INVALID_PI_INFO = "Invalid Input, PI info is invalid";
    public static readonly AGE_UPDTAE_ERROR = "InvalidError in Updating age of members";
    public static readonly INVALID_MASTER_RESPONSE = "Invalid or Empty Master Data Response";
    public static readonly EMPTY_RESPONSE = "Empty Response from API";

    public static readonly INTERNAL_ERROR = "Internal Error";
    public static readonly INVALID_RESPONSE = "Invalid Response";
    public static readonly EMAIL_NOT_FOUND = "Email not found from Google";
    public static readonly AUTHENTICATION_FAILED = "Authentication failed. Invalid user details.";
    public static readonly FILE_NOT_FOUND = "File not found";
    public static readonly VALIDATION_ERROR = "Validation Error";
    public static readonly BAD_REQUEST = "Missing request data.";

    public static readonly ITMS_NOT_FOUND_RESPONSE = "Ticket ID Not Found on ITMS";
    public static readonly LMW_NOT_FOUND_RESPONSE = "Ticket ID Not Found On LMW";
    public static readonly UNEXPECTED_ERROR = "UNEXPECTED ERROR";
    public static readonly ITMS_UPDATE_SUCESS_RESPONSE = "ITMS UPDATE SUCCESS";
    public static readonly ITMS_GET_POLICY_SUCCESS_RESPONSE = "ITMS GET Response Success";
    public static readonly INCORRECT_FILE_FORMAT = "Incorrect File Format";
    public static readonly FILE_SIZE_EXCEEDED = "File size exceeds limit";
    public static readonly CSV_VALIDATION_FAILED = "CSV validation failed";

    public static readonly DB_QUERY_FAILED = "Db query failed. Mongo Error.";
    public static readonly OBJECT_ID_INVALID = "Object ID invalid";
    public static readonly MASTER_DATA_STAGE_FAILED = "Error occured during master stage";
    public static readonly INITIAL_STAGE_FAILED = "Error occurred at initial stage";
    public static readonly MAX_RETRY_REACHED = "MAX retry reached";
    public static readonly VEHICLE_INFO_VALIDATION_FAILED = "Vehicle category or versionId missing";
    public static readonly LMS_SUCCESS_STATUS = "SUCCESSFULLY SENT TO LMS";
    public static readonly NOT_LMS_STATUS = "NOT LMS LEAD";
    public static readonly LMS_TAGGING_FAILED_ON_LMW = "LMS lead_id tagging failed in LMW";
    public static readonly ERROR_FETCHING_DETAILS_FROM_LMW =
        "Error fetching records from LMW using registration number";
    public static readonly ERROR_UPDATE_DETAILS_IN_ITMS = "Error updating mobile number in ITMS";
    public static readonly RENEWAL_DATA_UPDATION_FAILED = "Error while updating source/mobile";
    public static readonly SOURCE_AND_LMS_ELIGIBILITY_FAILED = "Error while updating source and lms eligibility";
    public static readonly TENANT_API_FAILED = "Error while calling Tenant API";
    public static readonly RTO_API_ERROR = "Error while calling RTO API";
    public static readonly LMS_POS_LEADID_TAGGING_FAILED = "Error while tagging lms_lead_id or pos token in LMW";
    public static readonly FAILED_PUSH_LMS = "Failed to push lead in motor lms";
    public static readonly FAILED_PUSH_LMW = "Failed to push lead in motor lMW";
    public static readonly FAILED_PREPARE_DATA = "Failed in preparing motor LMS data";
    public static readonly FAILED_DECRYPTING = "Failed in Decrypting motor lms data";
    public static readonly FAILED_AT_TOKEN_POS = "Failed to generate token on Pos";
    public static readonly FAILED_VALIDATION = "Failed in lms fields validations";
    public static readonly LMS_API_FAILED = "Failed at LMS Create API";
    public static readonly ULMS_API_FAILED = "Failed at ULMS Create API";
    public static readonly POS_API_FAILED = "Failed at Pos Create APi";
    public static readonly PAYMENT_DONE_POLICY_NOT_BOOKED = "Payment Done but Policy Not Booked";
    public static readonly SELECTED_QUOTES_SUCCESS_RESPONSE = "data updated successfully"; // Note : do not change this, bitly will break
    public static readonly QUEUE_DATA_IN_PROGRESS = "Data is already in progress state";
    public static readonly LEAD_SUCCESS = "Lead is in success stage";
    public static readonly NO_DATA_FOUND = "No data found for given condition.";
    public static readonly MOTOR_OFFLINE_LEAD_NOT_FOUND = "Motor Offline Leads not found";
    public static readonly DIALER_LEAD_NOT_FOUND = "Dialer Leads not found";
    public static readonly DIALER_SAME_DEALER_CUSTOMER_PHONE = "Dealer and Customer having same phone number";
    public static readonly LMW_FAILED_RESPONSE = "Failure response from LMW";
    public static readonly MOTOR_LMW_OFFLINE_SYNCING_SUCCESS = "Success";
    public static readonly MOTOR_LMW_OFFLINE_SYNCING_FAILURE = "Failed";
    public static readonly OFFLINE_SYNCING_CRON_LEAD_NOT_FOUND = "No lead found";
    public static readonly OFFLINE_SYNCING_CRON_SUCCESS = "Successfully Processed";
    public static readonly LMS_API_UPDATE_FAILED = "Failed at updating mobileEmail on LMS";
    public static readonly SUPPORT_EMAIL_NOT_ALLOWED = "Support email address is not allowed as recipient";
    public static readonly FAILED_AT_LEAD_STEP_UPDATE = "Failed at LMS Lead Step Update API";
    public static readonly PYP_PARSING_ENQUEUE_FAILED = "Failed to enqueue lead for PYP parsing";
    public static readonly PYP_PARSING_DLQ_FAILED = "Failed to process PYP parsing dead-letter message";
    public static readonly PYP_POLICY_PARSING_FAILED = "PYP policy parsing failed";

    public static readonly RENEWAL_NOTICE_MESSAGE = {
        RENEWAL_NOTICE_NOTIFICATION_RECEIVED: "Notification received",
        PROCESS_INITIATED: "Process Initiated",
        RENEWAL_NOTICES_UPLOADED_IN_DB: "Renewal Notices Uploaded in DB",
        RENEWAL_NOTICE_DUPLICATE_DOCUMENT: "Duplicate Renewal Notice Document",
        SCANNED_PDF_FILE_NOT_SUPPORTED: "Scanned PDF file is not supported",
    };

    public static readonly RENEWAL_NOTICE_ERROR = {
        //ERROR CODE          : ERROR MESSAGE
        RN_01: "Empty Parser Response",
        RN_02: "Error in getting parsed data from setHealthPolicyNumber",
        RN_03: "No lead found from ITMS using fileName",
        RN_04: "No booked lead found between 90 days date range",
        // RN_05: "Failed To Paste Doc Url In ITMS",
        RN_05: "No lead found from ITMS",
        RN_06: "Error in getting ticket data from setHealthTicketId",
        RN_07: "Failed To Paste Doc Url In ITMS",
        RN_08: "Failed to tag renewal notice to ITMS from sendHealthRnToItms",
        // RN_09: "Failed To Paste Doc Url In LMW",
        RN_09: "Lead not present on LMW",
        // RN_10: "Failed to tag renewal notice to LMW from sendHealthRnToLmw",
        RN_10: "Failed To Paste Doc Url In LMW",
        RN_11: "Error in motor set policy number",
        RN_12: "Failed to tag renewal notice to ITMS from sendMotorRnToItms",
        RN_13: "Failed to tag renewal notice to LMW from sendMotorRnToLmw",
        RN_14: "Missing policyId or s3Url",
        RN_15: "Page size not found in config",
        RN_16: "No filter found",
        RN_17: "No Data Received From Parser",
        RN_18: "Error in setting splitted data",
        RN_19: "Error from Parser",
        RN_20: "Error in getting ticket data from setMotorTicketId",
        RN_21: "Error in motor set policy number for splittedPdf",
        RN_22: "OCR Format with invalid Filename",
        RN_23: "Unable to parse policy number",
        RN_24: "Unable to download renewal notice",
        RN_25: "Unable to parse insurer name",
        RN_26: "RN Link and Policy Number is Empty",
        RN_27: "Policy Number is Empty",
        RN_28: "RN Link is Empty",
        RN_29: "Unable to download renewal notice",
        RN_30: "error while processing sheet data",
        RN_31: "Future expiry date",
        RN_32: "Renewal notice PDF download/upload failed",
    };
    public static readonly LEAD_PUSH_ERROR = {
        // ERROR_CODE : "ERROR_MESSAGE"
        //motor error
        MLS002: "versionId or vehicle category is incorrect",
        MLS003: "Error in checking or creating new lead",
        MLS005: "LMW Lead Creation Failed",
        MLS006: "LMS Lead Creation Failed",
        MLS007: "LMS lead_id tagging failed in LMW",
        MLS008: "Error at processDlqData",
        MLS009: "Error at repushing motor lead",
        MLS010: "No data found while repusing lead",
        MLS011: "Lead is in success stage",
        MLS012: "Internal Error",
        MLS013: "Internal Error",
        MLS014: "Data is already in progress state",
        MLS015: "Could Not found reporting managers UUID",
        MLS016: "Error fetching masked policy document",
        MLS017: "Error while updating source and lms eligibility",
        MLS018: "Error pushing data for B2B communication",
        MLS019: "Error while updating source/mobile",
        MLS020: "Failed to fetch configuration data",
        MLS021: "Email or Phone number is incorrect",
        MLS022: "MAX retry reached",
        MLS023: "Error occurred at initial stage",
        MLS024: "Config Data is empty or disabled",
        MLS025: "Failed to fetch central version ID",
        BSA001: "Failed to fetch version ID from brokerage service",
        //health error
        HLS001: "Error at checking or creating Lead Data",
        HLS002: "Error in Updating age of members",
        HLS003: "Email or Phone number is incorrect", //Business
        HLS005: "Invalid or Empty Master Data Response",
        HLS006: "Error at Processing lead for master",
        HLS007: "Error at Processiing lead on LMW",
        HLS008: "Error at Processiing lead on LMS",
        HLS009: "Error at Updating failed lead status",
        HLS010: "Error at processDlqData",
        HLS011: "Error at checking if dialer lead",
        HLS012: "Error at updating LMS id in LMW",
        HLS013: "Data is already in progress state",
        HLS015: "No data found while repushing health lead",
        HLS016: "Lead is in success stage",
        HLS017: "Error at repushing health lead",
        HLS018: "Error pushing data for B2B communication",
        HLS019: "Config Data is empty or disabled",
        HLS022: "Could Not found reporting managers UUID",
    };

    public static readonly INSURER_OFFLINE_LINK_GEN = {
        PROPOSER_DOB_MISSING: "Proposer Dob is missing.",
        POLICY_END_DATE_MISSING: "Policy End date is missing.",
    };

    public static readonly NO_CONFIG_FOUND = "Config Data is empty or disabled.";
    public static readonly BITLY_ITMS_MULTIPLE_LEAD_FOUND = "Multiple Lead Found On Itms";
    public static readonly FAILED_AT_DATA_PREPRATION = "Unable to prepare data for Communication";
    public static readonly INVALID_COMMUNICATION_TYPE = "Invalid partner communication type";
    public static readonly COMMUNICATION_SERVICE_ERROR = "Communication service error.";

    public static readonly EMPTY_RESPONSE_DATA = "Response data is empty";
    public static readonly RENEWAL_LINK_MISSING = "Renewal link is missing";

    public static readonly RENEWAL_CHATBOT_MAIL_ALREADY_TRIGGERED = "Mail Already Sent To Advisor";
    public static readonly LEAD_NOT_PUSHED_TO_LMW = "Lead Not Pushed";

    public static readonly UTM_ERRORS = {
        FAILED_UTM_GEN: "Failed to generate UTM link",
        UTM_ENTRY_FAIL: "Failed to create entry for UTM Generation",
        UTM_CREATE_QUERY_FAIL: "Create Db query for UTM module failed",
        UTM_TRACK_FAIL: "Failed at UTM track and redirect.",
        UTM_DOC_NOT_FOUND: "Utm Doc not found.",
    };

    public static COMMUNICATION_REPORT_ERROR = {
        INVALID_COMM_TYPE: "Invalid Communication Type Selected.",
        INVALID_CAMPAIGN_TYPE: "Invalid Campaign Selected.",
        MISSING_ITMS_ID: "Missing ITMS Id in request.",
    };

    public static readonly UNABLE_TO_DOWNLOAD_RENEWAL_NOTICE = "Unable to download renewal notice";
    public static readonly RENEWAL_NOTICE_NOT_FOUND = "Unable, No renewal notice found for the case.";
    public static readonly PAYMENT_LINK_NOT_FOUND = "Unable, No payment link found for the case.";
    public static readonly BROKERAGE_PREMIUM_API_FAILED = "Failed at fetching Premium from Brokerage";

    public static readonly CONTACT_DETAILS_UPDATE_MESSAGE = {
        PROCESS_INITIATED: "Process Initiated",
        MOBILE_FAILED: "Invalid contact number",
        EMAIL_FAILED: "Invalid email address",
        INVALID_ITMS_ID: "Invalid or missing ITMS ID",
    };
    public static readonly B2C_LOST_RENEWALS = {
        ITMS_DETAILS_NOT_FOUND: "ITMS details not found",
        ERROR_IN_PREPARING_LMW_DATA: "Error in preparing LMW data",
        LEAD_NOT_SAVED_IN_LMW: "Lead not saved in LMW",
    };
    public static readonly INVALID_REQUEST = "Invalid Request";
    public static readonly ERROR_IN_GETTING_PAYMENT_DETAILS = "Error in getting payment details";

    public static readonly PARTNER_INFO_NOT_FOUND = "Partner info not found";
    public static readonly INVALID_PREMIUM = "Invalid Premium";
    public static readonly NO_POLICY_DATA_FOUND = "No Renewal policy data found";
    public static readonly MOTOR_OFFLINE_BOOKING = {
        CREATE_AND_BOOK_TICKET_ERROR: "Error while creating and booking ticket in ITMS",
        PREPARE_DATA_ERROR: "Error while preparing data to save",
        CHECK_AND_CREATE_DATA_ERROR: "Error while checking and creating data",
        CREATE_OFFLINE_POLICY_ERROR: "Error while creating offline booking in ITMS",
        FAILED_TO_CREATE_TICKET_IN_ITMS: "Failed to create ticket in ITMS",
        // The registration number parsed out of the uploaded policy PDF does not match the lead's.
        // Both texts are shown verbatim to the LMS agent, so they must read as instructions.
        REG_NO_MISMATCH: "Wrong policy doc uploaded. Please re-upload correct doc.",
        REG_NO_NOT_PARSED:
            "Unable to parse registration number from policy doc. Please re-upload the correct doc.",
        REG_NO_MISSING_IN_LMS:
            "Registration number is missing for this lead. Please update the lead before booking offline.",
        OFFLINE_REQ_OBJ_ERROR: "Error while creating offline data object",
        UPLOAD_DOC_OFFLINE_POLICY_ERROR: "Error while uploading doc for offline policy in ITMS",
    };

    public static readonly ITMS_V1_ERRORS = {
        UPDATE_MOBILE_EMAIL_ERROR: "Error while updating mobile/email in ITMS",
        CREATE_OFFLINE_POLICY_ERROR: "Error while creating offline policy in ITMS",
        UPLOAD_DOC_OFFLINE_POLICY_ERROR: "Error while uploading document for offline policy in ITMS",
    };
    public static readonly LIFE_PERSISTENCY_INTEGRATION_CONSUMER_FAILED =
        "Life Persistency Integration Consumer Failed";
    public static readonly LIFE_PERSISTENCY_INTEGRATION_PROCESS_FAILED = "Life Persistency Integration Process Failed";
    public static readonly FAILED_TO_FETCH_LIFE_BROKERAGE_DATA = "Failed To fetch Life Brokerage Data";
    public static readonly LIFE_PERSISTENCY_INTEGRATION_REPORT_FAILED = "Life Persistency Integration Report Failed";
    public static readonly LIFE_PERSISTENCY_INTEGRATION_SUMMARY_FAILED = "Life Persistency Integration Summary Failed";
    public static readonly LIFE_PERSISTENCY_INTEGRATION_INSURER_DATA_FAILED =
        "Life Persistency Integration Insurer Data Failed";
    public static readonly LIFE_PERSISTENCY_INTEGRATION_QUERY_DATA_FAILED =
        "Life Persistency Integration Query Data Failed";
    public static readonly LIFE_PERSISTENCY_ALERTING_SEND_MAIL_FAILED = "Life Persistency Alerting Send Mail Failed";
    public static readonly LIFE_PERSISTENCY_ALERTING_GET_ERROR_DATA_FAILED =
        "Life Persistency Alerting Get Error Data Failed";
    public static readonly LIFE_LEAD_PUSH_FAILED = "Life Lead Push Failed";
    public static readonly ERROR_IN_GETTING_LIFE_UNPROCESSED_DATA = "Error in getting life unprocessed data";
    public static readonly ERROR_IN_MRKING_LIFE_LEAD_IN_PROGRESS = "Error in marking life lead in progress";
    public static readonly ERROR_IN_SENDING_LIFE_LEAD_TO_DST = "Error in sending life lead to DST";
    public static readonly ERROR_IN_GETTING_DECRYPTED_DATA = "Error in getting decrypted data";
    public static readonly ERROR_IN_PREPARING_DST_REQUEST_BODY = "Error in preparing DST request body";
    public static readonly POLICY_DOCUMENT_SYNC = {
        S3_UPLOAD_FAILED: "Policy document S3 upload failed",
        RENEWAL_SERVICE_UPDATE_FAILED: "Policy document update failed in renewal service",
        MASKING_FAILED: "Policy document masking failed",
        LMW_UPDATE_FAILED: "Policy document update failed in LMW",
    };
}
