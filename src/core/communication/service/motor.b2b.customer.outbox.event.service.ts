import { Inject, Injectable } from "@nestjs/common";
import { IB2BCustomerCommunicationQuery } from "../interfaces/communication.interface";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import { MotorB2BCustomerOutboxEventRepository } from "../repositories/motor.b2b.customer.outbox.event.repository";
import { MotorLmwApiService } from "src/core/common/services/motorLmwApi.service";
import { RabbitMqClient } from "src/lib/RabbitMqClient.lib";
import moment = require("moment-timezone");
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import { CommonB2CCommunicationService } from "./common-b2c-communication.service";
import { ICommunicationConfig } from "src/core/common/interfaces/IConfig";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";

@Injectable()
export class MotorB2BCustomerOutboxEventService {
    constructor(
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly outboxEventRepository: MotorB2BCustomerOutboxEventRepository,
        private readonly motorLmwApiService: MotorLmwApiService,
        private readonly rabbitMqClient: RabbitMqClient,
        private readonly communicationConfigRepository: CommunicationConfigRepository,
        private readonly commonB2CCommunicationService: CommonB2CCommunicationService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    /**
     * Create outbox events for B2B motor customer communication
     * @param query - IB2BCustomerCommunicationQuery with remaining_days and optional motor_lead_id
     * @returns Result object with success status and count of inserted records
     */
    async createOutboxEvents(query: IB2BCustomerCommunicationQuery) {
        try {
            // 1. Fetch leads
            const leads = await this.fetchLeads(query);
            if (!leads || leads.length === 0) {
                return Promise.resolve({
                    success: true,
                    message: "No leads found to process",
                    insertedCount: 0,
                });
            }

            // 2. Create and insert outbox entries
            const notificationType = this.getNotificationType(query.remaining_days);
            const result = await this.createAndInsertOutboxEntries(leads, notificationType, query.remaining_days);

            return Promise.resolve(result);
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            const errorDetail = error?.message || error?.toString() || JSON.stringify(error) || "Unknown error";
            return Promise.reject(
                ResponseFormatter.getFormattedError("MB2BOES002", MessageConstants.INTERNAL_ERROR, errorDetail),
            );
        }
    }

    /**
     * Get notification type from remaining days
     * @param remainingDays - Remaining days before policy expiry
     * @returns Notification type string (T_45, T_30, T_15, T_7, T_1, T_0)
     */
    private getNotificationType(remainingDays: number): string {
        return `T_${remainingDays}`;
    }

    /**
     * Calculate date range for pyp_end_date query
     * Returns range from today to remainingDays from today
     * Uses IST (Asia/Kolkata) timezone for date calculation
     * Note: pyp_end_date is stored as string in DB, so we return ISO date strings
     * @param remainingDays - Target remaining days
     * @returns Date range object with $gte and $lte as ISO date strings
     */
    private getDateRange(remainingDays: number): { $gte: string; $lte: string } {
        // Get today's date in IST
        const todayIST = moment.tz("Asia/Kolkata");
        const todayYear = todayIST.year();
        const todayMonth = todayIST.month();
        const todayDate = todayIST.date();

        // Calculate target expiration date: today + remainingDays
        // For example, if today is 23/01/2026 and remainingDays is 7, target date is 30/01/2026
        const targetDate = moment.utc([todayYear, todayMonth, todayDate, 0, 0, 0, 0]).add(remainingDays, "days");

        // Format as YYYY-MM-DD to match pyp_end_date format in database
        const targetDateString = targetDate.format("YYYY-MM-DD");

        // Since pyp_end_date is stored as "YYYY-MM-DD" string format, we use the same format for comparison
        // Both $gte and $lte use the same date string since we want exact date match
        return {
            $gte: targetDateString,
            $lte: targetDateString,
        };
    }

    /**
     * Build aggregation pipeline for fetching leads without outbox entries
     * @param notificationType - Notification type (T_45, T_30, etc.)
     * @param dateRange - Date range for pyp_end_date query (ISO date strings)
     * @param limit - Optional limit for results (defaults to constant)
     * @returns Aggregation pipeline array
     */
    private buildAggregationPipeline(
        notificationType: string,
        dateRange: { $gte: string; $lte: string },
        limit?: number,
    ): any[] {
        const limitValue = limit || Constants.B2B_CUSTOMER_OUTBOX_EVENT_BATCH_LIMIT;
        return [
            // Step 1: Match motor leads
            {
                $match: {
                    eligibleForLMS: false,
                    previous_insurer_id: { $in: Constants.B2B_CUSTOMER_MOTOR_COMMUNICATION_INSURER_IDS },
                    vehicle_category: Constants.RENEWAL_VEHICLE_TYPE["2"],
                    renewal_policy_type: {
                        $in: [
                            Constants.POLICY_TYPE_CONSTANTS.comprehensive,
                            Constants.POLICY_TYPE_CONSTANTS.own_damage,
                        ],
                    },
                    status: "SUCCESS",
                    isDealerEmailSameAsProposer: false,
                    isDealerMobileSameAsProposer: false,
                    pyp_end_date: dateRange,
                },
            },
            // Step 2: Lookup outbox entries
            // Check if an outbox entry exists with _id = "{motor_lead_mongo_id}_{notification_type}"
            {
                $lookup: {
                    from: Constants.B2B_CUSTOMER_OUTBOX_EVENT_COLLECTION,
                    let: {
                        leadMongoId: { $toString: "$_id" }, // Convert ObjectId to string
                    },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $eq: [
                                        "$_id", // Outbox event _id (string format: "{motor_lead_id}_T_7")
                                        {
                                            $concat: ["$$leadMongoId", "_", notificationType], // e.g., "507f1f77bcf86cd799439011_T_7"
                                        },
                                    ],
                                },
                            },
                        },
                    ],
                    as: "outbox_entry", // Array: empty [] if no match, or [outboxDoc] if match found
                },
            },
            // Step 3: Filter out leads that already have outbox entry
            {
                $match: {
                    outbox_entry: { $size: 0 }, // No matching outbox entry
                },
            },
            // Step 4: Limit results
            {
                $limit: limitValue,
            },
        ];
    }

    /**
     * Fetch leads based on query conditions
     * @param query - IB2BCustomerCommunicationQuery with remaining_days and optional motor_lead_id
     * @returns Array of motor leads
     */
    private async fetchLeads(query: IB2BCustomerCommunicationQuery): Promise<any[]> {
        try {
            // If motor_lead_id is present, fetch only 1 lead
            if (query.motor_lead_id) {
                const lead = await this.motorLeadRepository.findOne({
                    _id: query.motor_lead_id,
                    eligibleForLMS: false,
                    previous_insurer_id: { $in: Constants.B2B_CUSTOMER_MOTOR_COMMUNICATION_INSURER_IDS },
                    vehicle_category: Constants.RENEWAL_VEHICLE_TYPE["2"],
                    renewal_policy_type: {
                        $in: [
                            Constants.POLICY_TYPE_CONSTANTS.comprehensive,
                            Constants.POLICY_TYPE_CONSTANTS.own_damage,
                        ],
                    },
                    status: "SUCCESS",
                    isDealerEmailSameAsProposer: false,
                    isDealerMobileSameAsProposer: false,
                });
                return lead ? [lead] : [];
            }

            // Otherwise, use aggregation pipeline with $lookup
            const notificationType = this.getNotificationType(query.remaining_days);
            const dateRange = this.getDateRange(query.remaining_days);

            const aggregationPipeline = this.buildAggregationPipeline(notificationType, dateRange, query.limit);

            const leads = await this.motorLeadRepository.aggregateQuery(aggregationPipeline);

            return leads || [];
        } catch (error) {
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOES001",
                    MessageConstants.DB_QUERY_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    /**
     * Prepare outbox entry object from lead data
     * @param lead - Motor lead document
     * @param notificationType - Notification type (T_45, T_30, etc.)
     * @returns Outbox entry object
     */
    /**
     * Prepare outbox entry with template configs and variables
     * @param lead - Motor lead document
     * @param notificationType - Notification type (T_45, T_30, etc.)
     * @param remainingDays - Remaining days before policy expiry
     * @returns Outbox entry object with template configs and variables
     */
    private async prepareOutboxEntry(lead: any, notificationType: string, remainingDays: number): Promise<any> {
        try {
            // Build config names - convert notificationType from T_7 to T-7 (underscore to hyphen)
            const configSuffix = notificationType.replace("_", "-"); // T_7 -> T-7, T_45 -> T-45, etc.
            const whatsappConfigName = `B2B_MOTOR_WHATS-APP_${configSuffix}`;
            const emailConfigName = `B2B_MOTOR_EMAIL_${configSuffix}`;

            // Fetch configs for WhatsApp and Email
            const [whatsappConfig, emailConfig] = await Promise.all([
                this.communicationConfigRepository.findOne({
                    config_name: whatsappConfigName,
                    product_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                    business_source: Constants.businessSource.B2B,
                    status: 1,
                }),
                this.communicationConfigRepository.findOne({
                    config_name: emailConfigName,
                    product_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                    business_source: Constants.businessSource.B2B,
                    status: 1,
                }),
            ]);

            if (!whatsappConfig || !emailConfig) {
                const missingConfigs = [];
                if (!whatsappConfig) missingConfigs.push(whatsappConfigName);
                if (!emailConfig) missingConfigs.push(emailConfigName);
                throw new Error(
                    `Communication config(s) not found in database: ${missingConfigs.join(
                        ", ",
                    )}. Please insert the config documents first.`,
                );
            }

            // Map template variables with actual values from lead
            const whatsappTemplateVariables = this.mapTemplateVariables(
                whatsappConfig.config_value?.template_variable_mapping || {},
                lead,
                remainingDays,
            );

            const emailTemplateVariables = this.mapTemplateVariables(
                emailConfig.config_value?.template_variable_mapping || {},
                lead,
                remainingDays,
            );

            const emailSubjectVariables = this.mapTemplateVariables(
                emailConfig.config_value?.subject_variable_mapping || {},
                lead,
                remainingDays,
            );

            // Generate RENEWAL_LINK for WhatsApp and Email
            const [whatsappRenewalLink, emailRenewalLink] = await Promise.all([
                this.generateRenewalLink(whatsappConfig, lead, Constants.PRODUCT_TYPE_MAPPING.motor),
                this.generateRenewalLink(emailConfig, lead, Constants.PRODUCT_TYPE_MAPPING.motor),
            ]);

            // Update RENEWAL_LINK in template variables if it exists
            if (
                Object.prototype.hasOwnProperty.call(whatsappTemplateVariables, "RENEWAL_LINK") ||
                Object.prototype.hasOwnProperty.call(whatsappTemplateVariables, "link")
            ) {
                const renewalLinkKey = Object.prototype.hasOwnProperty.call(whatsappTemplateVariables, "RENEWAL_LINK")
                    ? "RENEWAL_LINK"
                    : "link";
                whatsappTemplateVariables[renewalLinkKey] = whatsappRenewalLink?.url || "";
            }

            if (Object.prototype.hasOwnProperty.call(emailTemplateVariables, "RENEWAL_LINK")) {
                emailTemplateVariables["RENEWAL_LINK"] = emailRenewalLink?.url || "";
            }

            return {
                _id: `${lead._id}_${notificationType}`,
                itms_ticket_id: lead.itms_ticket_id,
                lmw_mongo_id: lead.lmw_mongo_id || lead._id?.toString(),
                registration_number: lead.registration_number || "",
                prev_policy_number: lead.prev_policy_number || "",
                prev_policy_type: lead.prev_policy_type || "",
                vehicle_category: lead.vehicle_category || "",
                previous_insurer_name: lead.previous_insurer_name || "",
                notification_type: notificationType,
                remaining_days: remainingDays,
                payload: {
                    itms_ticket_id: lead.itms_ticket_id,
                    remaining_days: remainingDays,
                    mobile: lead.mobile_number_decrypted || lead.mobile_number || "",
                    email: lead.customer_email_decrypted || lead.customer_email || "",
                    customer_name: lead.customer_name || "",
                },
                whatsapp_template_name: whatsappConfig.config_value?.template_name || "",
                whatsapp_template_variables: whatsappTemplateVariables,
                email_template_name: emailConfig.config_value?.template_name || "",
                email_template_variables: emailTemplateVariables,
                email_subject_variables: emailSubjectVariables,
                status: Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.NEW,
                whatsapp_status: null,
                email_status: null,
                policy_status: null,
                retry_count: 0,
                max_retries: Constants.B2B_CUSTOMER_OUTBOX_EVENT_MAX_RETRIES,
                publish_error: null,
                last_publish_attempt_at: null,
            };
        } catch (error) {
            throw new Error(`Error preparing outbox entry for lead ${lead._id}: ${error.message}`);
        }
    }

    /**
     * Map template variables with actual values from lead
     * @param templateVariableMapping - Template variable mapping from config
     * @param lead - Motor lead document
     * @param remainingDays - Remaining days before policy expiry
     * @returns Object with template variables mapped to actual values
     */
    private mapTemplateVariables(
        templateVariableMapping: Record<string, string>,
        lead: any,
        remainingDays: number,
    ): Record<string, any> {
        const mappedVariables: Record<string, any> = {};

        for (const [templateVar, leadField] of Object.entries(templateVariableMapping)) {
            if (leadField === "") {
                // Empty string means calculated value (e.g., days_left, POLICY_EXPIRY_DAYS)
                if (templateVar === "days_left" || templateVar === "POLICY_EXPIRY_DAYS") {
                    mappedVariables[templateVar] = remainingDays;
                } else {
                    mappedVariables[templateVar] = "";
                }
            } else {
                // Get value from lead using the field path
                const value = this.getNestedValue(lead, leadField);
                mappedVariables[templateVar] = value || "";
            }
        }

        return mappedVariables;
    }

    /**
     * Get nested value from object using dot notation path
     * @param obj - Object to get value from
     * @param path - Dot notation path (e.g., "customer_name", "pyp_end_date")
     * @returns Value from object or empty string
     */
    private getNestedValue(obj: any, path: string): any {
        if (!path || path === "") {
            return "";
        }
        // For simple paths (no dots), directly access the property
        if (!path.includes(".")) {
            return obj[path] || "";
        }
        // For nested paths, split and traverse
        const keys = path.split(".");
        let value = obj;
        for (const key of keys) {
            if (value && typeof value === "object" && key in value) {
                value = value[key];
            } else {
                return "";
            }
        }
        return value || "";
    }

    /**
     * Generate renewal link with UTM tracking
     * @param config - Communication config
     * @param lead - Motor lead document
     * @param productType - Product type (motor)
     * @returns Object with trackingId and url
     */
    private async generateRenewalLink(
        config: ICommunicationConfig,
        lead: any,
        productType: string,
    ): Promise<{ trackingId?: string; url: string }> {
        try {
            const renewalLinkData = await this.commonB2CCommunicationService.prepareRenewalLinkWithUtm(
                config,
                lead,
                productType,
                Constants.businessSource.B2B,
            );
            return renewalLinkData || { url: "" };
        } catch (error) {
            // Log error but don't fail the entire process
            return { url: "" };
        }
    }

    /**
     * Create and insert outbox entries in bulk
     * @param leads - Array of motor leads
     * @param notificationType - Notification type (T_45, T_30, etc.)
     * @returns Result object with success status and count of inserted records
     */
    private async createAndInsertOutboxEntries(
        leads: any[],
        notificationType: string,
        remainingDays: number,
    ): Promise<any> {
        // Prepare outbox entries for bulk insert (async)
        const outboxEntriesPromises = leads.map((lead) =>
            this.prepareOutboxEntry(lead, notificationType, remainingDays).catch((error) => {
                throw new Error(
                    `Failed to prepare outbox entry for lead ${lead._id} (itms_ticket_id: ${lead.itms_ticket_id}): ${
                        error.message || error
                    }`,
                );
            }),
        );
        const outboxEntries = await Promise.all(outboxEntriesPromises);

        if (outboxEntries.length === 0) {
            return {
                success: true,
                message: "No outbox entries to insert",
                insertedCount: 0,
                totalLeads: leads.length,
            };
        }

        // Bulk insert with ordered: false
        try {
            const result = await this.outboxEventRepository.insertMany(outboxEntries, {
                ordered: false, // Continue on duplicate key error
            });

            return {
                success: true,
                message: "Outbox events created successfully",
                insertedCount: Array.isArray(result) ? result.length : outboxEntries.length,
                totalLeads: leads.length,
            };
        } catch (error: any) {
            // Handle bulk write errors
            // If error is duplicate key error, it's expected (race condition)
            if (error.code === 11000) {
                // Duplicate key errors are expected if another cron already inserted
                // Count successful inserts from error.writeErrors
                const insertedCount = outboxEntries.length - (error.writeErrors?.length || 0);
                return {
                    success: true,
                    message: "Outbox events created with some duplicates (expected in race conditions)",
                    insertedCount: insertedCount,
                    totalLeads: leads.length,
                    duplicateCount: error.writeErrors?.length || 0,
                };
            }
            // Other errors should be thrown
            throw error;
        }
    }

    /**
     * Prepare queue message payload for outbox event
     * @param outboxEvent - Outbox event document
     * @param channel - Communication channel (WHATSAPP or EMAIL)
     * @returns Queue message object
     */
    private prepareQueueMessage(outboxEvent: any, channel: string): any {
        const isWhatsApp = channel === Constants.COMMUNICATION_CHANNEL.WHATSAPP;
        return {
            _id: `${outboxEvent._id}_${channel}`, // "{outbox_id}_{channel}" Example: "31183265_T_45_WHATSAPP"
            product_type: Constants.PRODUCT_TYPE_MAPPING.motor,
            communication_medium: isWhatsApp
                ? Constants.COMMUNICATION_MEDIUM.WHATSAPP
                : Constants.COMMUNICATION_MEDIUM.EMAIL,
            remaining_days: outboxEvent.remaining_days,
            itms_ticket_id: outboxEvent.itms_ticket_id,
            lmw_mongo_id: outboxEvent.lmw_mongo_id,
            notification_type: outboxEvent.notification_type, // Include notification_type in queue message
            registration_number: outboxEvent.registration_number,
            prev_policy_number: outboxEvent.prev_policy_number,
            prev_policy_type: outboxEvent.prev_policy_type,
            vehicle_category: outboxEvent.vehicle_category,
            previous_insurer_name: outboxEvent.previous_insurer_name,
            data: {
                template_name: isWhatsApp ? outboxEvent.whatsapp_template_name : outboxEvent.email_template_name,
                template_variable: JSON.stringify(
                    isWhatsApp ? outboxEvent.whatsapp_template_variables : outboxEvent.email_template_variables,
                ),
                subject_variable: isWhatsApp ? undefined : JSON.stringify(outboxEvent.email_subject_variables || {}),
                to: JSON.stringify(
                    isWhatsApp
                        ? { [outboxEvent.payload.mobile]: outboxEvent.payload.customer_name }
                        : { [outboxEvent.payload.email]: outboxEvent.payload.customer_name },
                ),
                reference_type: Constants.PRODUCT_TYPE_MAPPING.motor,
                reference_id: outboxEvent.lmw_mongo_id,
            },
            business_source: Constants.businessSource.B2B,
            trackingId: "",
            outbox_id: outboxEvent._id,
            channel: channel,
        };
    }

    /**
     * Publish outbox event to queue
     * @param outboxEvent - Outbox event document
     * @returns Promise resolving to success status
     */
    private async publishToQueue(outboxEvent: any): Promise<void> {
        try {
            // Publish WhatsApp message
            this.logger.debug(`Publishing WhatsApp message for outbox event: ${outboxEvent._id}`);
            const whatsappMessage = this.prepareQueueMessage(outboxEvent, Constants.COMMUNICATION_CHANNEL.WHATSAPP);
            await this.rabbitMqClient.producer(
                Constants.QUEUE_CONFIG.b2bCustomerCommunicationExchange,
                Constants.QUEUE_CONFIG.b2bCustomerCommunicationRoutingKey,
                whatsappMessage,
            );

            // Publish Email message
            this.logger.debug(`Publishing Email message for outbox event: ${outboxEvent._id}`);
            const emailMessage = this.prepareQueueMessage(outboxEvent, Constants.COMMUNICATION_CHANNEL.EMAIL);
            await this.rabbitMqClient.producer(
                Constants.QUEUE_CONFIG.b2bCustomerCommunicationExchange,
                Constants.QUEUE_CONFIG.b2bCustomerCommunicationRoutingKey,
                emailMessage,
            );
        } catch (error) {
            this.logger.error(`Error publishing to queue for outbox event ${outboxEvent._id}:`, error);
            throw error;
        }
    }

    /**
     * Build query conditions for fetching pending outbox events
     * @returns Query conditions object
     */
    private buildOutboxEventQueryConditions(): any {
        return {
            status: {
                $in: [
                    Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.NEW,
                    Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.FAILED,
                ],
            },
            retry_count: { $lt: Constants.B2B_CUSTOMER_OUTBOX_EVENT_MAX_RETRIES },
            policy_status: { $ne: Constants.B2B_CUSTOMER_OUTBOX_EVENT_POLICY_STATUS.BOOKED },
        };
    }

    /**
     * Fetch pending outbox events based on query conditions or specific _id
     * @param outboxEventId - Optional specific outbox event _id to fetch
     * @param limit - Optional limit for results (defaults to constant)
     * @returns Array of outbox event documents
     */
    private async fetchPendingOutboxEvents(outboxEventId?: string, limit?: number): Promise<any[]> {
        // If specific _id is provided, fetch only that event
        if (outboxEventId) {
            const event = await this.outboxEventRepository.findOne({ _id: outboxEventId });
            return event ? [event] : [];
        }

        // Otherwise, fetch using query conditions and limit
        const queryConditions = this.buildOutboxEventQueryConditions();
        const limitValue = limit || Constants.B2B_CUSTOMER_OUTBOX_EVENT_WORKER_BATCH_LIMIT;
        const outboxEvents = await this.outboxEventRepository.find(queryConditions, null, null, null, limitValue);
        return outboxEvents || [];
    }

    /**
     * Mark outbox events as IN_PROGRESS to prevent other crons from picking them
     * @param outboxEvents - Array of outbox event documents
     * @returns Number of successfully updated events
     */
    private async markEventsAsInProgress(outboxEvents: any[]): Promise<number> {
        if (outboxEvents.length === 0) {
            return 0;
        }

        try {
            const eventIds = outboxEvents.map((event) => event._id);
            const updateData = {
                status: Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.IN_PROGRESS,
                last_publish_attempt_at: new Date(),
            };

            const result: any = await this.outboxEventRepository.updateMany({ _id: { $in: eventIds } }, updateData);

            return result?.modifiedCount || result?.nModified || 0;
        } catch (error) {
            return 0;
        }
    }

    /**
     * Extract unique lmw_mongo_ids from outbox events
     * @param outboxEvents - Array of outbox event documents
     * @returns Array of unique lmw_mongo_ids
     */
    private extractLmwMongoIds(outboxEvents: any[]): string[] {
        const lmwMongoIdsSet = new Set<string>();
        for (const event of outboxEvents) {
            if (event.lmw_mongo_id && typeof event.lmw_mongo_id === "string") {
                lmwMongoIdsSet.add(event.lmw_mongo_id);
            }
        }
        return Array.from(lmwMongoIdsSet);
    }

    /**
     * Check which leads are booked by calling LMW API
     * @param lmwMongoIds - Array of lmw_mongo_ids to check
     * @returns Array of booked lmw_mongo_ids
     */
    private async checkBookedLeads(lmwMongoIds: string[]): Promise<string[]> {
        if (lmwMongoIds.length === 0) {
            return [];
        }

        try {
            const bookedLeadsResponse: any = await this.motorLmwApiService.getBookedLeads(
                Constants.MODULE_NAMES.COMMUNICATION,
                lmwMongoIds,
            );

            // Extract booked lead IDs from response
            // API returns array of strings (lmw_mongo_ids) or array of objects with lmw_mongo_id
            if (Array.isArray(bookedLeadsResponse)) {
                return bookedLeadsResponse
                    .map((lead: any) => {
                        if (typeof lead === "string") {
                            return lead;
                        }
                        return lead?.lmw_mongo_id || lead?._id || null;
                    })
                    .filter((id: any): id is string => Boolean(id) && typeof id === "string");
            }
            return [];
        } catch (error) {
            // Log error but continue processing - we'll treat all as unbooked if API fails
            return [];
        }
    }

    /**
     * Separate outbox events into booked and unbooked based on booked lead IDs
     * @param outboxEvents - Array of outbox event documents
     * @param bookedLmwIds - Array of booked lmw_mongo_ids
     * @returns Object with bookedEvents and unbookedEvents arrays
     */
    private separateBookedAndUnbookedEvents(
        outboxEvents: any[],
        bookedLmwIds: string[],
    ): { bookedEvents: any[]; unbookedEvents: any[] } {
        const bookedEvents: any[] = [];
        const unbookedEvents: any[] = [];

        for (const event of outboxEvents) {
            if (bookedLmwIds.includes(event.lmw_mongo_id)) {
                bookedEvents.push(event);
            } else {
                unbookedEvents.push(event);
            }
        }

        return { bookedEvents, unbookedEvents };
    }

    /**
     * Update booked events' policy_status to BOOKED
     * @param bookedEvents - Array of booked outbox event documents
     * @returns Number of successfully updated events
     */
    private async updateBookedEvents(bookedEvents: any[]): Promise<number> {
        let updatedCount = 0;
        for (const event of bookedEvents) {
            try {
                await this.outboxEventRepository.updateById(event._id, {
                    policy_status: Constants.B2B_CUSTOMER_OUTBOX_EVENT_POLICY_STATUS.BOOKED,
                });
                updatedCount++;
            } catch (error) {
                console.error(`Error updating booked event ${event._id}:`, error);
            }
        }
        return updatedCount;
    }

    /**
     * Publish unbooked events to queue and handle failures
     * @param unbookedEvents - Array of unbooked outbox event documents
     * @returns Object with publishedCount and failedPublishCount
     */
    private async publishUnbookedEvents(unbookedEvents: any[]): Promise<{
        publishedCount: number;
        failedPublishCount: number;
    }> {
        let publishedCount = 0;
        let failedPublishCount = 0;

        for (let i = 0; i < unbookedEvents.length; i++) {
            const event = unbookedEvents[i];
            try {
                // Publish to queue (status already updated to IN_PROGRESS)
                await this.publishToQueue(event);
                publishedCount++;
            } catch (error) {
                // Update status to FAILED and increment retry_count
                failedPublishCount++;
                try {
                    await this.outboxEventRepository.updateById(event._id, {
                        status: Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.FAILED,
                        retry_count: (event.retry_count || 0) + 1,
                        publish_error: error.message || JSON.stringify(error),
                        last_publish_attempt_at: new Date(),
                    });
                } catch (updateError) {
                    console.error(`Error updating failed event ${event._id}:`, updateError);
                }
            }
        }

        return { publishedCount, failedPublishCount };
    }

    /**
     * Process and publish failed/unprocessed outbox events
     * @param outboxEventId - Optional specific outbox event _id to process
     * @param limit - Optional limit for results (defaults to constant)
     * @returns Result object with success status and processing details
     */
    async processAndPublishOutboxEvents(outboxEventId?: string, limit?: number) {
        try {
            // 1. Fetch pending outbox events
            this.logger.log("Processing outbox events", { outboxEventId, limit });
            const outboxEvents = await this.fetchPendingOutboxEvents(outboxEventId, limit);

            if (!outboxEvents || outboxEvents.length === 0) {
                return Promise.resolve({
                    success: true,
                    message: "No outbox events found to process",
                    processedCount: 0,
                    publishedCount: 0,
                    bookedCount: 0,
                });
            }

            // 2. Mark all fetched events as IN_PROGRESS immediately to prevent other crons from picking them
            await this.markEventsAsInProgress(outboxEvents);

            // 3. Extract unique lmw_mongo_ids
            const lmwMongoIds = this.extractLmwMongoIds(outboxEvents);

            // 4. Check booked leads
            const bookedLmwIds = await this.checkBookedLeads(lmwMongoIds);

            // 5. Separate booked and unbooked events
            const { bookedEvents, unbookedEvents } = this.separateBookedAndUnbookedEvents(outboxEvents, bookedLmwIds);

            // 6. Update booked events' policy_status to BOOKED
            const bookedUpdateCount = await this.updateBookedEvents(bookedEvents);
            // 7. Publish unbooked events to queue
            const { publishedCount, failedPublishCount } = await this.publishUnbookedEvents(unbookedEvents);

            return Promise.resolve({
                success: true,
                message: "Outbox events processed successfully",
                totalEvents: outboxEvents.length,
                processedCount: outboxEvents.length,
                publishedCount: publishedCount,
                bookedCount: bookedUpdateCount,
                failedPublishCount: failedPublishCount,
            });
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MB2BOES003",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(error),
                ),
            );
        }
    }
}
