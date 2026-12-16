import * as amqplib from "amqplib";
import * as amqpConMgr from "amqp-connection-manager";
import { Injectable, Logger } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { QueueLogService } from "src/common/queueLog/queueLog.service";

@Injectable()
export class RabbitMqClient {
    private static _instance: RabbitMqClient;
    private static connection: amqpConMgr.AmqpConnectionManager;
    private static channel: amqpConMgr.ChannelWrapper;
    private static connectionOptions = {
        hostname: Constants.RABBITMQ.HOST,
        port: Constants.RABBITMQ.PORT,
        username: Constants.RABBITMQ.USER_NAME,
        password: Constants.RABBITMQ.PASSWORD,
        reconnectTime: Constants.RABBITMQ.RECONNECT_TIME_IN_SECONDS,
    };
    private static queueConfig = Constants.QUEUE_CONFIG;
    private static motorPypQueueConfig = Constants.ADVANCED_MOTOR_BOT_CONFIG.QUEUE;
    private static prefetchCount = Constants.RABBITMQ.PREFETCH_COUNT;

    private constructor(private queueLogService: QueueLogService) {}

    // TEMP DIAGNOSTIC: logs heap usage around each RMQ consumer invocation so we can
    // pinpoint which queue's consumer grows the heap before an OOM crash.
    private static logConsumerHeap(label: string, msgSizeKB?: number) {
        try {
            const mem = process.memoryUsage();
            Logger.log(
                `HEAP_MONITOR [RMQ:${label}] ` +
                    `heapUsed=${Math.round(mem.heapUsed / 1024 / 1024)}MB ` +
                    `heapTotal=${Math.round(mem.heapTotal / 1024 / 1024)}MB ` +
                    `rss=${Math.round(mem.rss / 1024 / 1024)}MB` +
                    (msgSizeKB !== undefined ? ` msgSizeKB=${msgSizeKB}` : ""),
            );
        } catch (e) {
            // diagnostic logging must never disrupt message consumption
        }
    }

    public static async initialize(queueLogService: QueueLogService) {
        try {
            if (!RabbitMqClient._instance) {
                RabbitMqClient._instance = new RabbitMqClient(queueLogService);
            }
            await RabbitMqClient.getConnection();
            if (!RabbitMqClient.channel) {
                await RabbitMqClient.getChannel();
            }
            return RabbitMqClient._instance;
        } catch (err) {
            throw new Error("Raabitmq initlization failed");
        }
    }

    public async producer(
        exchangeName: string,
        routingKey: string,
        data: any,
        queueName?: string,
        xDelay?: number,
        xRetries?: number,
        ttl?: number,
        priority?: number,
        timeout?: number,
    ): Promise<boolean> {
        try {
            const publishOptions: any = {
                persistent: true,
            };

            if (xDelay) {
                publishOptions.headers = {
                    "x-delay": xDelay * 1000,
                };
            }

            if (xRetries) {
                if (!publishOptions.headers) {
                    publishOptions.headers = {};
                }
                publishOptions.headers["x-retries"] = xRetries;
            }

            if (ttl) {
                publishOptions.expiration = ttl;
            }
            if (priority) {
                publishOptions.priority = priority;
            }
            if (timeout) {
                publishOptions.timeout = timeout;
            }
            const name = exchangeName || queueName;
            await this.queueLogService.createLog(Constants.QUEUE_LOG_STATUSES.MESSAGE_PRODUCED, data, name);
            if (exchangeName) {
                await RabbitMqClient.channel.publish(exchangeName, routingKey, data, publishOptions);
            } else if (queueName) {
                await RabbitMqClient.channel.sendToQueue(queueName, data, publishOptions);
            }
            Logger.log("Rabbit MQ data inserted.");
            return true;
        } catch (exception) {
            Logger.error(`Rabbit MQ data insertion failed ${exception}`);
            return false;
        }
    }

    public async consumer(
        queueName: string,
        consumer: any,
        options?: {
            exchangeName?: string;
            routingKey?: string;
            autoAck?: boolean;
            skipDlq?: boolean;
        },
    ) {
        try {
            const consumeOptions: amqpConMgr.Options.Consume = {
                noAck: false,
            };

            RabbitMqClient.channel.consume(
                queueName,
                async (msg: amqplib.ConsumeMessage) => {
                    let consumedData: any = {};
                    try {
                        Logger.debug("Consumption Begin");
                        consumedData = JSON.parse(msg?.content?.toString());
                        Logger.debug("Consumed Data", { msg: consumedData });
                        await this.queueLogService.createLog(
                            Constants.QUEUE_LOG_STATUSES.MESSAGE_CONSUMED,
                            consumedData,
                            queueName,
                        );
                        // TEMP DIAGNOSTIC: heap before processing this message (msg size in KB)
                        RabbitMqClient.logConsumerHeap(
                            `${queueName}:before`,
                            Math.round((msg?.content?.length || 0) / 1024),
                        );
                        const res = await consumer.processConsumerData(consumedData);
                        // TEMP DIAGNOSTIC: heap after processing this message
                        RabbitMqClient.logConsumerHeap(`${queueName}:after`);
                        Logger.debug("Consumption End");
                        if (res.success || options.autoAck) {
                            return RabbitMqClient.channel.ack(msg);
                        }
                        const retries = msg.properties.headers["x-retries"] || 0;
                        console.log("Retries ", retries);
                        if (retries < Constants.RABBITMQ.RETRY_COUNT) {
                            const xRetries = retries + 1;
                            const published = await this.producer(
                                options.exchangeName,
                                options.routingKey,
                                consumedData,
                                "",
                                Constants.RABBITMQ.RETRY_DELAY_SEC,
                                xRetries,
                            );
                            if (!published) {
                                return RabbitMqClient.channel.nack(msg, false, true);
                            }
                            return RabbitMqClient.channel.ack(msg);
                        } else {
                            if (options.skipDlq) {
                                console.log("Retry exhausted, message discarded without DLQ");
                                return RabbitMqClient.channel.ack(msg);
                            }
                            console.log("Sent to Dlq");
                            return RabbitMqClient.channel.nack(msg, false, false); // Send to DLQ
                        }
                    } catch (exception) {
                        const detail =
                            JSON.stringify(exception) === "{}"
                                ? JSON.stringify(exception.message)
                                : JSON.stringify(exception);
                        Logger.error(`RMQ Name: ${queueName}, msg failed with exception: `, {
                            error: exception,
                            msg: consumedData,
                            queueName,
                        });
                        await this.queueLogService.createLog(
                            Constants.QUEUE_LOG_STATUSES.ERROR_CONSUMER,
                            detail,
                            queueName,
                        );
                        RabbitMqClient.channel.ack(msg);
                    }
                },
                consumeOptions,
            );
        } catch (exception) {
            Logger.error(`Error in connecting ${exception}`);
        }
    }

    public async dlqConsumer(
        queueName: string,
        consumer: any,
        slackNotifier: any,
        slackNotifyType: string = Constants.SLACK_NOTIFY_TYPE.DEAD_LETTER_QUEUE,
    ) {
        try {
            const consumeOptions: amqpConMgr.Options.Consume = {
                noAck: false,
            };
            RabbitMqClient.channel.consume(
                queueName,
                async (msg: amqplib.ConsumeMessage) => {
                    let consumedData: any = {};
                    try {
                        Logger.debug("Consumption Begin");
                        consumedData = JSON.parse(msg?.content?.toString());
                        await this.queueLogService.createLog(
                            Constants.QUEUE_LOG_STATUSES.MESSAGE_CONSUMED,
                            consumedData,
                            queueName,
                        );
                        // TEMP DIAGNOSTIC: heap before processing this DLQ message (msg size in KB)
                        RabbitMqClient.logConsumerHeap(
                            `DLQ:${queueName}:before`,
                            Math.round((msg?.content?.length || 0) / 1024),
                        );
                        const res = await consumer.processDlqData(consumedData);
                        // TEMP DIAGNOSTIC: heap after processing this DLQ message
                        RabbitMqClient.logConsumerHeap(`DLQ:${queueName}:after`);
                        slackNotifier.sendSlackNotification({
                            queue_name: queueName,
                            data: consumedData,
                            type: slackNotifyType,
                        });
                        Logger.debug("Consumption End");
                        RabbitMqClient.channel.ack(msg);
                    } catch (err) {
                        await this.queueLogService.createLog(
                            Constants.QUEUE_LOG_STATUSES.ERROR_CONSUMER,
                            JSON.stringify(err),
                            queueName,
                        );
                        Logger.error(`RMQ Name: ${queueName}, msg failed with exception: `, {
                            error: err,
                            msg: consumedData,
                            queueName,
                        });
                        RabbitMqClient.channel.ack(msg);
                    }
                },
                consumeOptions,
            );
        } catch (error) {
            Logger.error(`Error in connecting ${error}`);
        }
    }

    private static getConnectionUrl() {
        return (
            "amqp://" +
            this.connectionOptions.username +
            ":" +
            this.connectionOptions.password +
            "@" +
            this.connectionOptions.hostname +
            ":" +
            this.connectionOptions.port
        );
    }

    private static async getConnection() {
        try {
            if (!RabbitMqClient.connection) {
                RabbitMqClient.connection = await amqpConMgr.connect([this.getConnectionUrl()], {
                    reconnectTimeInSeconds: this.connectionOptions.reconnectTime,
                });
            }
            RabbitMqClient.connection.on("connect", (_arg: { connection: amqplib.Connection; url: string }) => {
                console.log("Rabbit MQ connected: %s", _arg.url);
            });

            RabbitMqClient.connection.on("disconnect", (_arg: { err: Error }) => {
                console.log("Rabbit MQ disconnected: %s", _arg.err.message);
            });

            RabbitMqClient.connection.on("error", (err: any) => {
                console.log("Something went wrong with connection: %o", err);
            });

            RabbitMqClient.connection.on("reconnecting", () => {
                console.log("Rabbit MQ is reconnecting");
            });
            return Promise.resolve(this.connection);
        } catch (exception) {
            return Promise.reject(exception);
        }
    }

    private static async getChannel() {
        try {
            const options: amqpConMgr.CreateChannelOpts = {
                json: true,
                setup: async (channel: amqplib.Channel) => {
                    return Promise.all([
                        // health lead flow
                        channel.prefetch(this.prefetchCount),
                        channel.assertExchange(
                            this.queueConfig.healthRenewalLeadExchange,
                            this.queueConfig.delayedExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertExchange(this.queueConfig.healthRenewalLeadDLX, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.queueConfig.healthRenewalLeadQueue, {
                            durable: true,
                            deadLetterExchange: this.queueConfig.healthRenewalLeadDLX,
                            deadLetterRoutingKey: this.queueConfig.healthRenewalLeadDlqRoutingKey,
                        }),
                        channel.assertQueue(this.queueConfig.healthRenewalLeadDLQ, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.healthRenewalLeadQueue,
                            this.queueConfig.healthRenewalLeadExchange,
                            this.queueConfig.healthRenewalLeadRoutingKey,
                        ),
                        channel.bindQueue(
                            this.queueConfig.healthRenewalLeadDLQ,
                            this.queueConfig.healthRenewalLeadDLX,
                            this.queueConfig.healthRenewalLeadDlqRoutingKey,
                        ),
                        // motor lead flow
                        channel.assertExchange(
                            this.queueConfig.motorRenewalLeadExchange,
                            this.queueConfig.delayedExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertExchange(this.queueConfig.motorRenewalLeadDLX, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.queueConfig.motorRenewalLeadQueue, {
                            durable: true,
                            deadLetterExchange: this.queueConfig.motorRenewalLeadDLX,
                            deadLetterRoutingKey: this.queueConfig.motorRenewalLeadDlqRoutingKey,
                        }),
                        channel.assertQueue(this.queueConfig.motorRenewalLeadDLQ, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.motorRenewalLeadQueue,
                            this.queueConfig.motorRenewalLeadExchange,
                            this.queueConfig.motorRenewalLeadRoutingKey,
                        ),
                        channel.bindQueue(
                            this.queueConfig.motorRenewalLeadDLQ,
                            this.queueConfig.motorRenewalLeadDLX,
                            this.queueConfig.motorRenewalLeadDlqRoutingKey,
                        ),
                        // motor PYP parsing flow
                        channel.assertExchange(
                            this.motorPypQueueConfig.EXCHANGE,
                            this.motorPypQueueConfig.EXCHANGE_TYPE,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertExchange(this.motorPypQueueConfig.DLX, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.motorPypQueueConfig.NAME, {
                            durable: true,
                            deadLetterExchange: this.motorPypQueueConfig.DLX,
                            deadLetterRoutingKey: this.motorPypQueueConfig.DLQ_ROUTING_KEY,
                        }),
                        channel.assertQueue(this.motorPypQueueConfig.DLQ, { durable: true }),
                        channel.bindQueue(
                            this.motorPypQueueConfig.NAME,
                            this.motorPypQueueConfig.EXCHANGE,
                            this.motorPypQueueConfig.ROUTING_KEY,
                        ),
                        channel.bindQueue(
                            this.motorPypQueueConfig.DLQ,
                            this.motorPypQueueConfig.DLX,
                            this.motorPypQueueConfig.DLQ_ROUTING_KEY,
                        ),
                        // policy document sync
                        channel.assertExchange(this.queueConfig.policyDocumentSyncExchange, "x-delayed-message", {
                            autoDelete: false,
                            durable: true,
                            arguments: { "x-delayed-type": "direct" },
                        }),
                        channel.assertQueue(this.queueConfig.policyDocumentSyncQueue, {
                            durable: true,
                        }),
                        channel.bindQueue(
                            this.queueConfig.policyDocumentSyncQueue,
                            this.queueConfig.policyDocumentSyncExchange,
                            this.queueConfig.policyDocumentSyncRoutingKey,
                        ),
                        // sme lead flow
                        channel.assertExchange(
                            this.queueConfig.smeRenewalLeadExchange,
                            this.queueConfig.delayedExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertExchange(this.queueConfig.smeRenewalLeadDLX, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.queueConfig.smeRenewalLeadQueue, {
                            durable: true,
                            deadLetterExchange: this.queueConfig.smeRenewalLeadDLX,
                            deadLetterRoutingKey: this.queueConfig.smeRenewalLeadDlqRoutingKey,
                        }),
                        channel.assertQueue(this.queueConfig.smeRenewalLeadDLQ, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.smeRenewalLeadQueue,
                            this.queueConfig.smeRenewalLeadExchange,
                            this.queueConfig.smeRenewalLeadRoutingKey,
                        ),
                        channel.bindQueue(
                            this.queueConfig.smeRenewalLeadDLQ,
                            this.queueConfig.smeRenewalLeadDLX,
                            this.queueConfig.smeRenewalLeadDlqRoutingKey,
                        ),
                        // offline booking sync
                        channel.assertQueue(this.queueConfig.renewalMotorOfflineBookingSync, { durable: true }),
                        channel.assertQueue(this.queueConfig.renewalHealthOfflineBookingSync, { durable: true }),
                        // life persistency integration
                        channel.assertQueue(this.queueConfig.renewalLifeTicketsSync, { durable: true }),
                        // life voice bot
                        channel.assertQueue(this.queueConfig.renewalLifeVoiceBotQueue, { durable: true }),
                        // life lead
                        channel.assertExchange(
                            this.queueConfig.lifeRenewalLeadPushLmwExchange,
                            this.queueConfig.delayedExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertQueue(this.queueConfig.lifeRenewalLeadPushLmwQueue, {
                            durable: true,
                        }),
                        channel.bindQueue(
                            this.queueConfig.lifeRenewalLeadPushLmwQueue,
                            this.queueConfig.lifeRenewalLeadPushLmwExchange,
                            this.queueConfig.lifeRenewalLeadPushLmwRoutingKey,
                        ),
                        // partner nudges
                        channel.assertExchange(
                            this.queueConfig.renewalPartnerNudgesExchange,
                            this.queueConfig.directExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                            },
                        ),
                        channel.assertQueue(this.queueConfig.renewalPartnerNudgesQueue, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.renewalPartnerNudgesQueue,
                            this.queueConfig.renewalPartnerNudgesExchange,
                            this.queueConfig.renewalPartnerNudgesRoutingKey,
                        ),
                        // communication queue
                        channel.assertExchange(
                            this.queueConfig.renewalCommunicationExchange,
                            this.queueConfig.delayedExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertExchange(this.queueConfig.renewalCommunicationDLX, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.queueConfig.renewalCommunicationQueue, {
                            durable: true,
                            deadLetterExchange: this.queueConfig.renewalCommunicationDLX,
                            deadLetterRoutingKey: this.queueConfig.renewalCommunicationDlqRoutingKey,
                        }),
                        channel.assertQueue(this.queueConfig.renewalCommunicationDLQ, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.renewalCommunicationQueue,
                            this.queueConfig.renewalCommunicationExchange,
                            this.queueConfig.renewalCommunicationRoutingKey,
                        ),
                        channel.bindQueue(
                            this.queueConfig.renewalCommunicationDLQ,
                            this.queueConfig.renewalCommunicationDLX,
                            this.queueConfig.renewalCommunicationDlqRoutingKey,
                        ),
                        // bitly link autogeneration
                        channel.assertQueue(this.queueConfig.renewalBitlyLinkAutoGen, { durable: true }),
                        //contact details updation
                        channel.assertExchange(this.queueConfig.contactDetailsUpdateExchange, "direct", {
                            durable: true,
                            autoDelete: false,
                        }),
                        channel.assertExchange(this.queueConfig.contactDetailsUpdateDLX, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.queueConfig.contactDetailsUpdateQueue, {
                            durable: true,
                            deadLetterExchange: this.queueConfig.contactDetailsUpdateDLX,
                            deadLetterRoutingKey: this.queueConfig.contactDetailsUpdateDlqRoutingKey,
                        }),
                        channel.assertQueue(this.queueConfig.contactDetailsUpdateDLQ, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.contactDetailsUpdateQueue,
                            this.queueConfig.contactDetailsUpdateExchange,
                            this.queueConfig.contactDetailsUpdateRoutingKey,
                        ),
                        channel.bindQueue(
                            this.queueConfig.contactDetailsUpdateDLQ,
                            this.queueConfig.contactDetailsUpdateDLX,
                            this.queueConfig.contactDetailsUpdateDlqRoutingKey,
                        ),
                        channel.assertExchange(this.queueConfig.renewalNoticeMotorExchange, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.queueConfig.renewalNoticeMotorQueue, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.renewalNoticeMotorQueue,
                            this.queueConfig.renewalNoticeMotorExchange,
                            this.queueConfig.renewalNoticeMotorRoutingKey,
                        ),
                        // health renewal tagging failed flow
                        channel.assertExchange(
                            this.queueConfig.healthRenewalTaggingFailedExchange,
                            this.queueConfig.delayedExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertQueue(this.queueConfig.healthRenewalTaggingFailedQueue, {
                            durable: true,
                        }),
                        channel.bindQueue(
                            this.queueConfig.healthRenewalTaggingFailedQueue,
                            this.queueConfig.healthRenewalTaggingFailedExchange,
                            this.queueConfig.healthRenewalTaggingFailedRoutingKey,
                        ),
                        // B2B customer communication flow
                        channel.assertExchange(
                            this.queueConfig.b2bCustomerCommunicationExchange,
                            this.queueConfig.delayedExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertExchange(this.queueConfig.b2bCustomerCommunicationDLX, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.queueConfig.b2bCustomerCommunicationQueue, {
                            durable: true,
                            deadLetterExchange: this.queueConfig.b2bCustomerCommunicationDLX,
                            deadLetterRoutingKey: this.queueConfig.b2bCustomerCommunicationDlqRoutingKey,
                        }),
                        channel.assertQueue(this.queueConfig.b2bCustomerCommunicationDLQ, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.b2bCustomerCommunicationQueue,
                            this.queueConfig.b2bCustomerCommunicationExchange,
                            this.queueConfig.b2bCustomerCommunicationRoutingKey,
                        ),
                        channel.bindQueue(
                            this.queueConfig.b2bCustomerCommunicationDLQ,
                            this.queueConfig.b2bCustomerCommunicationDLX,
                            this.queueConfig.b2bCustomerCommunicationDlqRoutingKey,
                        ),
                        // motor advanced bot (arrow-head) quotes flow
                        channel.assertExchange(
                            this.queueConfig.motorAdvancedBotQuotesExchange,
                            this.queueConfig.delayedExchangeType,
                            {
                                autoDelete: false,
                                durable: true,
                                arguments: { "x-delayed-type": "direct" },
                            },
                        ),
                        channel.assertExchange(this.queueConfig.motorAdvancedBotQuotesDLX, "direct", {
                            durable: true,
                        }),
                        channel.assertQueue(this.queueConfig.motorAdvancedBotQuotesQueue, {
                            durable: true,
                            deadLetterExchange: this.queueConfig.motorAdvancedBotQuotesDLX,
                            deadLetterRoutingKey: this.queueConfig.motorAdvancedBotQuotesDlqRoutingKey,
                        }),
                        channel.assertQueue(this.queueConfig.motorAdvancedBotQuotesDLQ, { durable: true }),
                        channel.bindQueue(
                            this.queueConfig.motorAdvancedBotQuotesQueue,
                            this.queueConfig.motorAdvancedBotQuotesExchange,
                            this.queueConfig.motorAdvancedBotQuotesRoutingKey,
                        ),
                        channel.bindQueue(
                            this.queueConfig.motorAdvancedBotQuotesDLQ,
                            this.queueConfig.motorAdvancedBotQuotesDLX,
                            this.queueConfig.motorAdvancedBotQuotesDlqRoutingKey,
                        ),
                    ]);
                },
            };

            if (!RabbitMqClient.channel) {
                RabbitMqClient.channel = await RabbitMqClient.connection.createChannel(options);
            }

            RabbitMqClient.channel.on("connect", () => {
                console.log("Rabbit MQ Channel connected");
            });

            RabbitMqClient.channel.on("close", () => {
                console.log("Rabbit MQ Channel closed");
            });

            RabbitMqClient.channel.on("error", (_arg: Error) => {
                console.log("Something went wrong with Rabbit MQ Channel : %o", _arg);
            });

            return Promise.resolve(this.channel);
        } catch (exception) {
            return Promise.reject(exception);
        }
    }
}
