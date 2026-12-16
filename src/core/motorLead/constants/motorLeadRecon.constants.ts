// Recon for motor leads marked pushed in ITMS but missing in motor_leads
export const MOTOR_LEAD_RECON = {
    TYPES: {
        TP: "TP",
        OD: "OD",
    },
    STATUS: {
        DETECTED: "DETECTED",
        IN_PROGRESS: "IN_PROGRESS",
        PUSHED: "PUSHED",
        RESOLVED: "RESOLVED",
        SKIPPED: "SKIPPED",
        FAILED: "FAILED",
    },
    CURSOR_CONFIG_NAME: {
        TP: "MOTOR_LEAD_RECON_CURSOR_TP",
        OD: "MOTOR_LEAD_RECON_CURSOR_OD",
    },
    ITMS_BOOKED_STATUS: 84,
    ITMS_LEAD_PUSH_FLAG: {
        NOT_PICKED: 0,
        PUSHED: 1,
    },
    WINDOW_DAYS: 2,
    HORIZON_DAYS: 70,
    MONGO_BATCH_SIZE: 2000,
    REPUSH_LIMIT: 50,
    GRACE_PERIOD_MINUTES: 30,
    // a row stays IN_PROGRESS only while its own PMS call runs (timeout 30s); older claims are from a crashed run
    IN_PROGRESS_TIMEOUT_MINUTES: 10,
    MAX_ATTEMPTS: 3,
    TIMEZONE: "Asia/Kolkata",
};
