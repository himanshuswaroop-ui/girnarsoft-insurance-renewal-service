import { Inject, Injectable } from "@nestjs/common";
import { RenewalNoticeRepository } from "../repositories/renewalNoticeModule.repository";
import { IRenewalNoticeConsumedData, IRenewalPolicyDetails } from "../interfaces/IRenewalNoticeConsumer.interface";
import { MotorLeadRepository } from "src/core/motorLead/repositories/motorLead.repository";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { Constants } from "src/config/constants/constants";
import { RnInputFileTypes } from "../schema/renewalNoticeModule.schema";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import moment from "moment-timezone";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import { IPmsMotorPolicyListResponse } from "src/core/common/interfaces/IItmsPmsAPI.interface";
import { RenewalNoticeMotorAPIRequestQueryDto } from "../dto/renewalNoticeModule.dto";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { BrokerageServiceAPIService } from "src/core/common/services/brokerageServiceAPI.service";
import { BitlyService } from "src/core/bitly/services/bitly.service";
@Injectable()
export class RenewalNoticeMotorAPIService {
    constructor(
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
        private readonly motorLeadRepository: MotorLeadRepository,
        private readonly documentAPIService: DocumentAPIService,
        private readonly s3UtilityService: S3UtilityService,
        private readonly itmsPmsApiService: ItmsPmsAPIService,
        private readonly brokerageAPIService: BrokerageServiceAPIService,
        private readonly bitlyService: BitlyService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    private readonly moduleName = Constants.MODULE_NAMES.RENEWAL_NOTICE;

    async processConsumerData(renewalNoticeData: IRenewalNoticeConsumedData) {
        try {
            const renewalPolicyDetails = renewalNoticeData.renewalPolicyDetails;
            const documentId = renewalNoticeData.renewalNoticePdfDocumentId;

            const lead = await this.motorLeadRepository.findOne({
                registration_number: renewalPolicyDetails.registrationNo,
                previous_insurer_id: renewalPolicyDetails.insurerId,
            } as any);

            // a PDF failure must not stop the bitly link from being processed
            const { s3Url, fileName, pdfFailed } = await this.tryDownloadRnAndUploadToS3(
                documentId,
                renewalPolicyDetails,
                renewalPolicyDetails.registrationNo,
            );

            if (!lead) {
                const rnRecord = await this.createMinimalRenewalNoticeRecord(
                    renewalPolicyDetails,
                    Constants.RENEWAL_NOTICE_CRON_CODES.MOTOR_SEARCH_ITMS,
                    null,
                    null,
                    documentId,
                    s3Url,
                    fileName,
                    pdfFailed,
                );
                // ticket not known yet: the bitly push waits for the setTicketId cron
                await this.attachInsurerBitly(rnRecord, renewalPolicyDetails.bitlyLink, false);
                return Promise.resolve({
                    success: true,
                    responseData: rnRecord,
                });
            }

            const itmsTicketId = String(lead.itms_ticket_id);

            const rnRecord = await this.processRenewalNoticeCreation(
                itmsTicketId,
                documentId,
                renewalPolicyDetails,
                lead,
                s3Url,
                fileName,
                pdfFailed,
            );
            // lead already found: push the bitly to LMW right away
            await this.attachInsurerBitly(rnRecord, renewalPolicyDetails.bitlyLink, true);

            return Promise.resolve({
                success: true,
                responseData: rnRecord._id.toString(),
            });
        } catch (err) {
            this.logger.error("RenewalNoticeConsumerService ~ processConsumerData ~ err:", err);
            return Promise.resolve({
                success: false,
                responseData: renewalNoticeData,
            });
        }
    }

    private async createMinimalRenewalNoticeRecord(
        renewalPolicyDetails: IRenewalPolicyDetails,
        cronCode: number,
        lead: any,
        itmsDetails: IPmsMotorPolicyListResponse,
        documentId: string,
        s3Url: string,
        fileName: string,
        pdfFailed = false,
    ) {
        const rnData: any = {
            s3_url: s3Url,
            cron_code: cronCode,
            business_type: Constants.RENEWAL_NOTICE_BUSINESS_TYPE.motor,
            status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.SUCCESS,
            file_name: fileName,
            formatted_file_name: fileName,
            insurer_name: "",
            insurer_id: renewalPolicyDetails.insurerId,
            broker_name: "GIBPL",
            broker_id: 1,
            itms_flag: 0,
            file_type: RnInputFileTypes.INSURER_API,
            retry: 0,
            rn_month: moment(renewalPolicyDetails.renewalDate).format("MMMM"),
            rn_year: moment(renewalPolicyDetails.renewalDate).format("YYYY"),
            chassis_number: renewalPolicyDetails.chassisNo,
            engine_number: renewalPolicyDetails.engineNo,
            policy_number: renewalPolicyDetails.policyNo,
            registration_number: renewalPolicyDetails.registrationNo,
            dealer_gcd_id: "",
            dealer_name: "",
            itms_ticket_id: String(itmsDetails?.id),
            policy_id: String(lead?.itms_ticket_id),
            middle_ware_id: itmsDetails?.middlewareId,
            policy_end_date: moment(renewalPolicyDetails.renewalDate).format("YYYY-MM-DD"),
            policy_start_date: lead?.pyp_start_date,
            source: lead?.source || itmsDetails?.policySource,
            sub_source: lead?.sub_source || itmsDetails?.policySubSource,
            vehicle_sub_type: "",
            vehicle_type: lead?.vehicle_category,
            renewal_notice_doc_id: documentId,
        };

        if (pdfFailed) {
            // record is kept (so the ticket search and bitly flow still run) but the RN itself is never tagged
            rnData.status = Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE;
            rnData.error_code = "RN_32";
            rnData.error_msg = MessageConstants.RENEWAL_NOTICE_ERROR.RN_32;
            if (cronCode === Constants.RENEWAL_NOTICE_CRON_CODES.SET_TICKET_ID) {
                // ticket already known: nothing left to do for this RN, keep sendRnToItms from picking it
                rnData.retry = Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_RETRY_MAX_COUNT + 1;
            }
        }

        const [created] = await this.renewalNoticeRepository.createMany([rnData]);
        return created;
    }

    private getS3MetaData(fileName: string, fileExt: string) {
        const bucketName = Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLBucket;
        const parentFolder = Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLParentFolder;
        const key = `${parentFolder}/${fileName}`;
        return { key, bucketName };
    }

    private getFileName(renewalNoticeData: IRenewalPolicyDetails, fileExt: string) {
        const baseName = `${renewalNoticeData.registrationNo || "renewal_notice"}_${Date.now()}`;
        // Ensure fileExt always has a dot at the front (".pdf", not "pdf")
        const ext = fileExt.startsWith(".") ? fileExt : `.${fileExt}`;
        return `${baseName}${ext}`;
    }

    public async getRenewalNoticeFromApi(query: RenewalNoticeMotorAPIRequestQueryDto) {
        try {
            const { limit, insurer_id, policy_end_date, expired_in_days, itms_ticket_id } = query;
            const responseData = [];
            const limitData = limit ?? 20;
            const findCondition: any = {
                renewal_doc_url: "",
            };

            if (insurer_id) {
                findCondition.previous_insurer_id = insurer_id;
            }
            if (itms_ticket_id) {
                findCondition.itms_ticket_id = itms_ticket_id;
            }
            if (policy_end_date) {
                findCondition.pyp_end_date = moment(policy_end_date).format("YYYY-MM-DD");
            } else if (expired_in_days) {
                findCondition.pyp_end_date = moment().add(expired_in_days, "days").format("YYYY-MM-DD");
            }

            const leadsArr = await this.motorLeadRepository.find(
                findCondition,
                {
                    itms_ticket_id: 1,
                    registration_number: 1,
                    pyp_start_date: 1,
                    source: 1,
                    sub_source: 1,
                    vehicle_category: 1,
                },
                { _id: -1 },
                0,
                limitData,
            );
            if (leadsArr.length === 0) {
                return Promise.resolve({
                    success: true,
                    responseData,
                });
            }

            for (const lead of leadsArr) {
                const renewalPolicyData = await this.brokerageAPIService.getRenewalPolicyData(
                    this.moduleName,
                    { registrationNumber: lead.registration_number },
                    String(lead.itms_ticket_id),
                );
                const documentId = renewalPolicyData[0].renewalNoticePdfDocumentId;
                if (!documentId) {
                    responseData.push({
                        itms_ticket_id: lead.itms_ticket_id,
                        registration_number: lead.registration_number,
                        renewal_policy_data: "No Renewal Notice PDF Document ID found",
                    });
                    continue;
                }
                const renewalPolicyDetails = renewalPolicyData[0].renewalPolicyDetails;
                const itmsTicketId = String(lead.itms_ticket_id);

                const { s3Url, fileName } = await this.downloadRnAndUploadToS3(
                    documentId,
                    renewalPolicyDetails,
                    itmsTicketId,
                );

                const rnRecord = await this.processRenewalNoticeCreation(
                    itmsTicketId,
                    documentId,
                    renewalPolicyDetails,
                    lead,
                    s3Url,
                    fileName,
                );

                responseData.push({
                    itms_ticket_id: lead.itms_ticket_id,
                    registration_number: lead.registration_number,
                    renewal_policy_data: rnRecord._id.toString(),
                });
            }

            return Promise.resolve({
                success: true,
                responseData,
            });
        } catch (err) {
            this.logger.error("RenewalNoticeMotorAPIService ~ getRenewalNoticeFromApi ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMA001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async processRenewalNoticeCreation(
        itmsTicketId: string,
        documentId: string,
        renewalPolicyDetails: IRenewalPolicyDetails,
        lead: any,
        s3Url: string,
        fileName: string,
        pdfFailed = false,
    ) {
        const itmsDetails = await this.itmsPmsApiService.getMotorPolicylist(
            this.moduleName,
            { requestedId: itmsTicketId },
            itmsTicketId,
        );

        const rnRecord = await this.createMinimalRenewalNoticeRecord(
            renewalPolicyDetails,
            Constants.RENEWAL_NOTICE_CRON_CODES.SET_TICKET_ID,
            lead,
            itmsDetails[0],
            documentId,
            s3Url,
            fileName,
            pdfFailed,
        );
        return rnRecord;
    }

    private async tryDownloadRnAndUploadToS3(
        documentId: string,
        renewalPolicyDetails: IRenewalPolicyDetails,
        uniq_identifier: string,
    ) {
        try {
            const { s3Url, fileName } = await this.downloadRnAndUploadToS3(
                documentId,
                renewalPolicyDetails,
                uniq_identifier,
            );
            return { s3Url, fileName, pdfFailed: false };
        } catch (err) {
            this.logger.error("RenewalNoticeMotorAPIService ~ tryDownloadRnAndUploadToS3 ~ RN PDF failed:", err);
            return { s3Url: "", fileName: "", pdfFailed: true };
        }
    }

    /**
     * Records the insurer bitly link against the renewal notice. When the ITMS ticket is already
     * known (pushNow) it is sent to LMW immediately, otherwise setTicketId pushes it once the
     * ticket is found. Bitly failures never fail the renewal notice itself.
     */
    private async attachInsurerBitly(rnRecord: any, bitlyLink: string, pushNow: boolean) {
        const bitlyUrl = bitlyLink?.trim();
        if (!bitlyUrl || !rnRecord?._id) {
            return;
        }
        try {
            const bitlyDoc = await this.bitlyService.createInsurerBitlyRecord(bitlyUrl, rnRecord.policy_number);
            const bitlyRecordId = String(bitlyDoc._id);
            await this.renewalNoticeRepository.update(rnRecord._id, {
                bitly_url: bitlyUrl,
                bitly_record_id: bitlyRecordId,
            });
            if (pushNow) {
                await this.bitlyService.pushInsurerBitlyToLmwById(bitlyRecordId, rnRecord.policy_id);
            }
        } catch (err) {
            this.logger.error("RenewalNoticeMotorAPIService ~ attachInsurerBitly ~ err:", err);
        }
    }

    private async downloadRnAndUploadToS3(
        documentId: string,
        renewalPolicyDetails: IRenewalPolicyDetails,
        uniq_identifier: string,
    ) {
        try {
            // call doc service to get document
            const { filePath, fileExt } = await this.documentAPIService.getDocumentWithDocId(
                this.moduleName,
                documentId,
                uniq_identifier,
            );

            const fileName = this.getFileName(renewalPolicyDetails, fileExt);
            const s3Meta = this.getS3MetaData(fileName, fileExt);

            const s3Data = await this.s3UtilityService.uploadToS3(s3Meta, filePath, fileName);

            // Remove the local file after successful S3 upload
            try {
                const fs = await import("fs/promises");
                await fs.unlink(filePath);
            } catch (err) {
                this.logger.warn(`Failed to remove local file at ${filePath}: ${err.message}`);
            }

            return {
                s3Url: s3Data.Location,
                fileName,
            };
        } catch (err) {
            this.logger.error("RenewalNoticeMotorAPIService ~ downloadRnAndUploadToS3 ~ err:", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNMA002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
