import { Inject, Injectable } from "@nestjs/common";
import { MotorB2BCustomerCommunicationRepository } from "../repositories/motor.b2b.customer.communication.repository";
import { MotorB2BCustomerOutboxEventRepository } from "../repositories/motor.b2b.customer.outbox.event.repository";
import { CommunicationAPIService } from "src/core/common/services/communicationsAPI.service";
import { WhatsAppCommunicationService } from "src/core/common/services/whatsAppCommunication.service";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { ICommunicationQueueMessage } from "../interfaces/communication.interface";

@Injectable()
export class MotorB2BCustomerCommunicationConsumerService {
    constructor(
        private communicationRepository: MotorB2BCustomerCommunicationRepository,
        private outboxEventRepository: MotorB2BCustomerOutboxEventRepository,
        private communicationAPIService: CommunicationAPIService,
        private whatsAppCommunicationService: WhatsAppCommunicationService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    /**
     * Main consumer method to process communication queue messages
     * @param queueMessage - Queue message from RabbitMQ
     * @returns Promise resolving to success status
     */
    async processConsumerData(queueMessage: ICommunicationQueueMessage) {
        try {
            // 1. Check and create/update communication record
            const shouldProcess = await this.checkAndCreateOrUpdateCommunication(queueMessage);
            if (!shouldProcess) {
                // Already processed or should be ignored - ack the message
                return Promise.resolve({
                    success: true,
                    message: "Communication already processed or ignored",
                });
            }

            // 2. Send communication based on channel
            const apiResponse = await this.sendCommunication(queueMessage);

            // 3. Update communication status based on API response
            await this.updateCommunicationStatus(queueMessage._id!, apiResponse, queueMessage.channel);

            // 4. Update outbox event status
            await this.updateOutboxEventStatus(queueMessage.outbox_id, queueMessage.channel, apiResponse);

            return Promise.resolve({
                success: true,
                message: "Communication processed successfully",
            });
        } catch (error) {
            this.logger.error("MotorB2BCustomerCommunicationConsumerService ~ processConsumerData ~ error:", error);
            // Update communication status to failed
            if (queueMessage._id) {
                await this.updateCommunicationStatusOnError(queueMessage._id, error);
            }
            // Update outbox event status
            await this.updateOutboxEventStatus(queueMessage.outbox_id, queueMessage.channel, null, error);

            return Promise.resolve({
                success: false,
                message: "Communication processing failed",
                error: error.message || JSON.stringify(error),
            });
        }
    }

    /**
     * Check if communication exists and create/update accordingly
     * @param queueMessage - Queue message
     * @returns true if should process, false if should ignore
     */
    private async checkAndCreateOrUpdateCommunication(queueMessage: ICommunicationQueueMessage): Promise<boolean> {
        try {
            const communicationId = queueMessage._id || `${queueMessage.outbox_id}_${queueMessage.channel}`;
            const existingCommunication = await this.communicationRepository.findOne({ _id: communicationId });
            let shouldProcess = false;

            if (!existingCommunication) {
                // Parse template variables from JSON string
                const templateVariables = queueMessage.data.template_variable
                    ? JSON.parse(queueMessage.data.template_variable)
                    : {};
                const subjectVariables = queueMessage.data.subject_variable
                    ? JSON.parse(queueMessage.data.subject_variable)
                    : {};

                // Create new communication record with IN_PROGRESS status
                await this.communicationRepository.create({
                    _id: communicationId,
                    itms_ticket_id: queueMessage.itms_ticket_id,
                    lmw_mongo_id: queueMessage.lmw_mongo_id || "",
                    remaining_days: queueMessage.remaining_days,
                    notification_type: queueMessage.notification_type,
                    channel: queueMessage.channel,
                    outbox_id: queueMessage.outbox_id,
                    registration_number: queueMessage.registration_number,
                    prev_policy_number: queueMessage.prev_policy_number,
                    prev_policy_type: queueMessage.prev_policy_type,
                    vehicle_category: queueMessage.vehicle_category,
                    previous_insurer_name: queueMessage.previous_insurer_name,
                    reference_type: queueMessage.data.reference_type || "",
                    reference_id: queueMessage.data.reference_id || "",
                    status: Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.IN_PROGRESS,
                    template_name: queueMessage.data.template_name,
                    template_variables: templateVariables,
                    subject_variables: subjectVariables,
                    retry: 0,
                    response: null,
                    error: null,
                    sent_at: null,
                });
                shouldProcess = true;
            } else {
                // Communication exists - check status
                const status = existingCommunication.status;
                const retry = existingCommunication.retry || 0;
                const maxRetry = Constants.B2B_CUSTOMER_OUTBOX_EVENT_MAX_RETRIES;

                // If IN_PROGRESS or SUCCESS, ignore and ack
                const isInProgressOrSuccess =
                    status === Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.IN_PROGRESS ||
                    status === Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.SUCCESS;

                // If FAILED and retry < max_retry, update to IN_PROGRESS and process
                const isFailedAndRetryable =
                    status === Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.FAILED && retry < maxRetry;

                if (isFailedAndRetryable) {
                    await this.communicationRepository.updateById(communicationId, {
                        status: Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.IN_PROGRESS,
                    });
                    shouldProcess = true;
                } else if (!isInProgressOrSuccess) {
                    // Otherwise ignore (already processed or max retries reached)
                    shouldProcess = false;
                }
            }

            return shouldProcess;
        } catch (error) {
            this.logger.error(
                "MotorB2BCustomerCommunicationConsumerService ~ checkAndCreateOrUpdateCommunication ~ error:",
                error,
            );
            throw error;
        }
    }

    /**
     * Send communication via API based on channel
     * @param queueMessage - Queue message
     * @returns API response
     */
    private async sendCommunication(queueMessage: ICommunicationQueueMessage): Promise<any> {
        try {
            const isWhatsApp = queueMessage.channel === Constants.COMMUNICATION_CHANNEL.WHATSAPP;
            const leadId = String(queueMessage.itms_ticket_id);

            // Parse template variables from JSON string
            const templateVariables = queueMessage.data.template_variable
                ? JSON.parse(queueMessage.data.template_variable)
                : {};
            const subjectVariables = queueMessage.data.subject_variable
                ? JSON.parse(queueMessage.data.subject_variable)
                : {};

            if (isWhatsApp) {
                // Prepare WhatsApp HSM request body
                // Parse 'to' field from JSON string to object, then extract phone number (key)
                const toObject = queueMessage.data.to ? JSON.parse(queueMessage.data.to) : {};
                // WhatsApp API expects 'to' to be a string (phone number), not an object
                const phoneNumber = Object.keys(toObject)[0] || "";
                const whatsappData = {
                    data: {
                        to: phoneNumber,
                        template_name: queueMessage.data.template_name,
                        data_attributes: templateVariables,
                    },
                };

                return await this.whatsAppCommunicationService.sendWhatsAppCommunication(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    whatsappData,
                    leadId,
                );
            } else {
                // Prepare Email request body
                // Email API expects 'to' as a JSON string (not comma-separated)
                const emailData = {
                    data: {
                        to: queueMessage.data.to, // Keep as JSON string
                        template_name: queueMessage.data.template_name,
                        template_variable: JSON.stringify(templateVariables),
                        subject_variable: JSON.stringify(subjectVariables),
                        reference_type: queueMessage.data.reference_type,
                        reference_id: queueMessage.data.reference_id,
                    },
                };

                return await this.communicationAPIService.sendEmailCommunication(
                    Constants.MODULE_NAMES.COMMUNICATION,
                    emailData,
                    leadId,
                );
            }
        } catch (error) {
            this.logger.error("MotorB2BCustomerCommunicationConsumerService ~ sendCommunication ~ error:", error);
            throw error;
        }
    }

    /**
     * Update communication status based on API response
     * @param communicationId - Communication document _id
     * @param apiResponse - API response
     */
    private async updateCommunicationStatus(communicationId: string, apiResponse: any, channel: string): Promise<void> {
        try {
            let status = Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.FAILED;
            let error: string | null = null;

            const isSuccess =
                channel === Constants.COMMUNICATION_CHANNEL.WHATSAPP
                    ? apiResponse?.whatsapp_status?.SUCCESS_IDS?.length > 0
                    : apiResponse && apiResponse.statusCode === 200 && apiResponse.status === "T";
            if (isSuccess) {
                status = Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.SUCCESS;
            } else {
                error = apiResponse?.message || JSON.stringify(apiResponse);
            }

            await this.communicationRepository.updateById(communicationId, {
                status,
                response: apiResponse,
                error,
                sent_at: new Date(),
                retry: await this.incrementRetry(communicationId),
            });
        } catch (error) {
            this.logger.error(
                "MotorB2BCustomerCommunicationConsumerService ~ updateCommunicationStatus ~ error:",
                error,
            );
            throw error;
        }
    }

    /**
     * Update communication status on error
     * @param communicationId - Communication document _id
     * @param error - Error object
     */
    private async updateCommunicationStatusOnError(communicationId: string, error: any): Promise<void> {
        try {
            await this.communicationRepository.updateById(communicationId, {
                status: Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.FAILED,
                error: error.message || JSON.stringify(error),
                retry: await this.incrementRetry(communicationId),
            });
        } catch (updateError) {
            this.logger.error(
                "MotorB2BCustomerCommunicationConsumerService ~ updateCommunicationStatusOnError ~ error:",
                updateError,
            );
        }
    }

    /**
     * Increment retry count for communication
     * @param communicationId - Communication document _id
     * @returns New retry count
     */
    private async incrementRetry(communicationId: string): Promise<number> {
        try {
            const communication = await this.communicationRepository.findOne({ _id: communicationId });
            return (communication?.retry || 0) + 1;
        } catch (error) {
            return 1;
        }
    }

    /**
     * Update outbox event status based on communication results
     * @param outboxId - Outbox event _id
     * @param channel - Communication channel (WHATSAPP or EMAIL)
     * @param apiResponse - API response (null if error)
     * @param error - Error object (if any)
     */
    private async updateOutboxEventStatus(
        outboxId: string,
        channel: string,
        apiResponse: any | null,
        error?: any,
    ): Promise<void> {
        try {
            const outboxEvent = await this.outboxEventRepository.findOne({ _id: outboxId });
            if (!outboxEvent) {
                this.logger.warn(`Outbox event not found: ${outboxId}`);
                return;
            }

            // Determine channel status
            const isSuccess =
                channel === Constants.COMMUNICATION_CHANNEL.WHATSAPP
                    ? apiResponse?.whatsapp_status?.SUCCESS_IDS?.length > 0
                    : apiResponse && apiResponse.statusCode === 200 && apiResponse.status === "T";
            const channelStatus = isSuccess ? "SUCCESS" : "FAILED";

            // Update channel-specific status
            const updateData: any = {};
            if (channel === Constants.COMMUNICATION_CHANNEL.WHATSAPP) {
                updateData.whatsapp_status = channelStatus;
            } else if (channel === Constants.COMMUNICATION_CHANNEL.EMAIL) {
                updateData.email_status = channelStatus;
            }

            // Get current statuses
            const currentWhatsappStatus = outboxEvent.whatsapp_status;
            const currentEmailStatus = outboxEvent.email_status;

            // Calculate overall status based on both channels
            const finalWhatsappStatus =
                channel === Constants.COMMUNICATION_CHANNEL.WHATSAPP ? channelStatus : currentWhatsappStatus;
            const finalEmailStatus =
                channel === Constants.COMMUNICATION_CHANNEL.EMAIL ? channelStatus : currentEmailStatus;

            const overallStatus = this.calculateOverallStatus(finalWhatsappStatus, finalEmailStatus);
            updateData.status = overallStatus;

            await this.outboxEventRepository.updateById(outboxId, updateData);
        } catch (error) {
            this.logger.error("MotorB2BCustomerCommunicationConsumerService ~ updateOutboxEventStatus ~ error:", error);
        }
    }

    /**
     * Calculate overall status based on WhatsApp and Email statuses
     * @param whatsappStatus - WhatsApp status (SUCCESS, FAILED, or null)
     * @param emailStatus - Email status (SUCCESS, FAILED, or null)
     * @returns Overall status code
     */
    private calculateOverallStatus(whatsappStatus: string | null, emailStatus: string | null): number {
        const whatsappSuccess = whatsappStatus === "SUCCESS";
        const emailSuccess = emailStatus === "SUCCESS";
        const whatsappFailed = whatsappStatus === "FAILED";
        const emailFailed = emailStatus === "FAILED";

        // Both successful
        if (whatsappSuccess && emailSuccess) {
            return Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.SUCCESS; // 2
        }

        // Either failed
        if (whatsappFailed || emailFailed) {
            return Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.FAILED; // 3
        }

        // One successful, one pending
        if (whatsappSuccess || emailSuccess) {
            return Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.IN_PROGRESS; // 1
        }

        // Both pending or null
        return Constants.B2B_CUSTOMER_OUTBOX_EVENT_STATUS.IN_PROGRESS; // 1
    }
}
