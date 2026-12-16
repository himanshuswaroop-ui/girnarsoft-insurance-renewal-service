import { Inject, Injectable } from "@nestjs/common";
import { CommunicationsReportsDto, LeadCommunicationParamsDto } from "../dto/communication.dto";
import { CommunicationsEmailRepository } from "../repositories/communication.email.repository";
import { CommunicationsSMSRepository } from "../repositories/communication.sms.repository";
import { CommunicationsWhatsappRepository } from "../repositories/communication.whatsapp.repository";
import { Constants } from "src/config/constants/constants";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import moment from "moment-timezone";
import { CommunicationConfigRepository } from "src/core/common/repositories/communicationConfig.repository";
import _ from "lodash";
import { CommunicationsSMSLead } from "../schema/communication.sms.schema";
import { CommunicationsEmailLead } from "../schema/communication.email.schema";
import { CommunicationsWhatsappLead } from "../schema/communication.whatsapp.schema";
import * as XLSX from "xlsx";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";

@Injectable()
export class CommunicationReportsService {
    // This service is used for fetching communication reports for sms, email and whatsapp
    constructor(
        private communicationsSMSRepository: CommunicationsSMSRepository,
        private communicationsWhatsappRepository: CommunicationsWhatsappRepository,
        private communicationsEmailRepository: CommunicationsEmailRepository,
        private communicationConfigRepository: CommunicationConfigRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async fetchCount(query: CommunicationsReportsDto, params: LeadCommunicationParamsDto) {
        try {
            const communicationDate: string = query?.communication_date;
            const communicationMedium: number = query?.communication_medium;

            if (communicationMedium) {
                const response = await this.fetchCountForCommunicationMedium(query, params);
                return response;
            }
            if (communicationDate) {
                const response = await this.fetchTotalCount(query, params);
                return response;
            }

            return Promise.resolve({ status: 200, response: "Please provide the required parameters" });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CRS001", MessageConstants.INTERNAL_ERROR));
        }
    }

    async fetchTotalCount(query: CommunicationsReportsDto, params: LeadCommunicationParamsDto) {
        try {
            const communicationDate: string = query?.communication_date;
            const productType: string = params?.productType;
            const businessSource: string = query?.business_source;

            const matchObj = {
                product_type: productType,
                createdAt: {
                    $gte: moment(communicationDate, "YYYY-MM-DD").startOf("day").toDate(),
                    $lte: moment(communicationDate, "YYYY-MM-DD").endOf("day").toDate(),
                },
                business_source: businessSource,
            };
            const groupObj = {
                // group by status - failed or success (0/1)
                _id: "$status",
                count: { $sum: 1 },
            };
            const projectionObj = {
                _id: 0,
                status: "$_id",
                count: 1,
            };

            const [smsCountData, whatsappCountData, emailCountData] = await Promise.all([
                this.communicationsSMSRepository.countDocsAggregate(matchObj, groupObj, projectionObj),
                this.communicationsWhatsappRepository.countDocsAggregate(matchObj, groupObj, projectionObj),
                this.communicationsEmailRepository.countDocsAggregate(matchObj, groupObj, projectionObj),
            ]);

            const responseData: any = [];

            responseData.push(
                this.prepareResponseObj(smsCountData, Constants.COMMUNICATION_MEDIUM.SMS),
                this.prepareResponseObj(whatsappCountData, Constants.COMMUNICATION_MEDIUM.WHATSAPP),
                this.prepareResponseObj(emailCountData, Constants.COMMUNICATION_MEDIUM.EMAIL),
            );

            return Promise.resolve(responseData);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CRS002", MessageConstants.INTERNAL_ERROR));
        }
    }

    async fetchCountForCommunicationMedium(query: CommunicationsReportsDto, params: LeadCommunicationParamsDto) {
        try {
            const productType: string = params.productType;
            const communicationDate: string = query.communication_date;
            const communicationMedium: number = query.communication_medium;
            const businessSource: string = query.business_source;

            const notificationTemplateData: any[] = await this.fetchTemplateValues(communicationMedium, productType);

            const matchObj = {
                product_type: productType,
                createdAt: {
                    $gte: moment(communicationDate, "YYYY-MM-DD").startOf("day").toDate(),
                    $lte: moment(communicationDate, "YYYY-MM-DD").endOf("day").toDate(),
                },
                status: { $in: [Constants.COMMUNICATION_STATUS.SUCCESS, Constants.COMMUNICATION_STATUS.FAILED] },
                business_source: businessSource,
            };

            const groupObj = {
                _id: { remaining_days: "$remaining_days", status: "$status" },
                count: { $sum: 1 },
            };

            const projectionObj = {
                _id: 0,
                frequency: "$_id.remaining_days",
                status: "$_id.status",
                count: 1,
            };

            let queryResponse;
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.SMS) {
                queryResponse = await this.communicationsSMSRepository.countDocsAggregate(
                    matchObj,
                    groupObj,
                    projectionObj,
                );
            }
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                queryResponse = await this.communicationsWhatsappRepository.countDocsAggregate(
                    matchObj,
                    groupObj,
                    projectionObj,
                );
            }
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                queryResponse = await this.communicationsEmailRepository.countDocsAggregate(
                    matchObj,
                    groupObj,
                    projectionObj,
                );
            }

            const responseObj = this.prepareResponseObjForCommMedium(queryResponse, notificationTemplateData);

            return Promise.resolve(responseObj);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CRS003", MessageConstants.INTERNAL_ERROR));
        }
    }

    async fetchDataDump(query: CommunicationsReportsDto, params: LeadCommunicationParamsDto) {
        try {
            const communicationMedium: number = query.communication_medium;
            const communicationDate: string = query.communication_date;
            const frequency: number = query.frequency;
            const productType: string = params.productType;
            const businessSource: string = query.business_source;

            const conditionObj: any = {
                product_type: productType,
                createdAt: {
                    $gte: moment(communicationDate, "YYYY-MM-DD").startOf("day").toDate(),
                    $lte: moment(communicationDate, "YYYY-MM-DD").endOf("day").toDate(),
                },
                remaining_days: frequency,
                business_source: businessSource,
            };

            const projectionObj: any = {
                data: 1,
                remaining_days: 1,
                product_type: 1,
                itms_ticket_id: 1,
                response: 1,
                status: 1,
            };

            let response: CommunicationsSMSLead | CommunicationsEmailLead | CommunicationsWhatsappLead;
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.SMS) {
                response = await this.communicationsSMSRepository.find(conditionObj, projectionObj);
            }
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                response = await this.communicationsWhatsappRepository.find(conditionObj, projectionObj);
            }
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                response = await this.communicationsEmailRepository.find(conditionObj, projectionObj);
            }

            return Promise.resolve(response);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CRS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async fetchTemplateValues(communicationMedium: number, product_type: string): Promise<any[]> {
        try {
            const options = {
                projection: { frequency: 1, config_value: 1, product_type: 1 },
            };
            const notificationConfigData = await this.communicationConfigRepository.find(
                {
                    business_source: Constants.businessSource.B2C,
                    communication_medium: communicationMedium,
                    product_type,
                },
                options,
            );
            return Promise.resolve(notificationConfigData);
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CRS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private prepareResponseObj(countData: any, communication_medium: number) {
        const responseObj = {
            medium: communication_medium,
            failed: 0,
            success: 0,
        };
        for (const obj of countData) {
            if (obj?.status === Constants.COMMUNICATION_STATUS.SUCCESS) {
                responseObj.success = obj?.count;
            }
            if (obj?.status === Constants.COMMUNICATION_STATUS.FAILED) {
                responseObj.failed = obj?.count;
            }
        }
        return responseObj;
    }

    private prepareResponseObjForCommMedium(queryResponse, notificationTemplateData: any[]) {
        const responseObj = [];
        for (const entry of queryResponse) {
            let record = _.find(responseObj, { frequency: entry.frequency });

            if (!record) {
                record = {
                    frequency: entry.frequency,
                    success: entry.status === Constants.COMMUNICATION_STATUS.SUCCESS ? entry.count : 0,
                    failure: entry.status === Constants.COMMUNICATION_STATUS.FAILED ? entry.count : 0,
                    templateName: _.find(notificationTemplateData, { frequency: entry.frequency })?.config_value
                        ?.template_name,
                };
                responseObj.push(record);
            } else {
                if (entry.status === Constants.COMMUNICATION_STATUS.SUCCESS) {
                    record.success = entry.count;
                }
                if (entry.status === Constants.COMMUNICATION_STATUS.FAILED) {
                    record.failure = entry.count;
                }
            }
        }

        return responseObj;
    }

    public async downloadFailureDump(query: CommunicationsReportsDto, params: LeadCommunicationParamsDto) {
        try {
            const communicationDate: string = query.communication_date;
            const productType: string = params.productType;
            const communicationMedium: number = query.communication_medium;
            const businessSource: string = query.business_source;

            const conditionObj = {
                product_type: productType,
                createdAt: {
                    $gte: moment(communicationDate, "YYYY-MM-DD").startOf("day").toDate(),
                    $lte: moment(communicationDate, "YYYY-MM-DD").endOf("day").toDate(),
                },
                business_source: businessSource,
                status: Constants.COMMUNICATION_STATUS.FAILED,
            };

            const projectionObj = {
                itms_ticket_id: 1,
                remaining_days: 1,
                product_type: 1,
                business_source: 1,
                response: 1,
                "data.data.template_name": 1,
            };

            let failureDump: any[];
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.SMS) {
                failureDump = await this.communicationsSMSRepository.find(conditionObj, projectionObj);
            }
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.WHATSAPP) {
                failureDump = await this.communicationsWhatsappRepository.find(conditionObj, projectionObj);
            }
            if (communicationMedium === Constants.COMMUNICATION_MEDIUM.EMAIL) {
                failureDump = await this.communicationsEmailRepository.find(conditionObj, projectionObj);
            }

            const fileBuffer = await this.prepareXlsx(failureDump);
            return fileBuffer;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CRS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async prepareXlsx(mongooseData: any[]): Promise<Buffer> {
        try {
            const objectDataArray = mongooseData.map((doc) => {
                const plainObject = doc.toObject();

                // Stringify any object field, including nested ones
                for (const key in plainObject) {
                    if (typeof plainObject[key] === "object" && plainObject[key] !== null) {
                        // Convert the entire nested object into a JSON string
                        plainObject[key] = JSON.stringify(plainObject[key]);
                    }
                }
                return plainObject;
            });
            const ws = XLSX.utils.json_to_sheet(objectDataArray);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Communication Failure Dump");

            const fileBuffer = await XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
            return fileBuffer;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CRS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
