import { Inject, Injectable } from "@nestjs/common";
import { InputDto, ISplitRnData } from "../interfaces/renewalNoticeModule.interface";
import { RenewalNoticeParamDto, RenewalNoticeRequestQueryDto } from "../dto/renewalNoticeModule.dto";
import { RenewalNoticePdfUploaderService } from "./renewalNoticeUploaderServices/renewalNoticePdfUploader.service";
import { RenewalNoticeSheetUploaderService } from "./renewalNoticeUploaderServices/renewalNoticeSheetUploader.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Constants } from "src/config/constants/constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { MotorRenewalNoticeService } from "./renewalNotice.motor.service";
import { HealthRenewalNoticeService } from "./renewalNotice.health.service";
import { RenewalNoticeRepository } from "../repositories/renewalNoticeModule.repository";
import moment from "moment-timezone";

@Injectable()
export class CommonFlowService {
    constructor(
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
        private readonly renewalNoticePdfUploaderService: RenewalNoticePdfUploaderService,
        private readonly renewalNoticeSheetUploaderService: RenewalNoticeSheetUploaderService,
        private readonly renewalNoticeMotorService: MotorRenewalNoticeService,
        private readonly renewalNoticeHealthService: HealthRenewalNoticeService,
        private readonly renewalNoticeRepository: RenewalNoticeRepository,
    ) {}

    private getService(productType: string) {
        if (productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
            return this.renewalNoticeMotorService;
        } else if (productType === Constants.PRODUCT_TYPE_MAPPING.health) {
            return this.renewalNoticeHealthService;
        }
    }

    async uploadRenewalNotice(reqData: InputDto<RenewalNoticeParamDto, Express.Multer.File>) {
        try {
            const fileType = reqData.params.file_type;
            if (fileType === Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.EXCEL) {
                const response = await this.renewalNoticeSheetUploaderService.processAndSaveSheetData(reqData);
            } else if (fileType === Constants.RENEWAL_NOTICE_INPUT_FILE_TYPES.PDF) {
                const response = await this.renewalNoticePdfUploaderService.processData(reqData);
            }
            return Promise.resolve({ message: MessageConstants.RENEWAL_NOTICE_MESSAGE.PROCESS_INITIATED, status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async setSheetData() {
        try {
            const response = await this.renewalNoticeSheetUploaderService.processRnSheetEntries();
            return Promise.resolve({
                message: MessageConstants.RENEWAL_NOTICE_MESSAGE.RENEWAL_NOTICES_UPLOADED_IN_DB,
                status: 200,
            });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async setPolicyNumber(productType: string, query: RenewalNoticeRequestQueryDto) {
        try {
            const service = this.getService(productType);
            const limit =
                query?.limit > 0 ? query.limit : Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PROCESSING_LIMIT;
            const response = service.setPolicyNumber(limit);
            return Promise.resolve({ message: MessageConstants.RENEWAL_NOTICE_MESSAGE.PROCESS_INITIATED, status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async setTicketId(productType: string, query: RenewalNoticeRequestQueryDto) {
        try {
            const service = this.getService(productType);
            const limit =
                query?.limit > 0 ? query.limit : Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PROCESSING_LIMIT;
            const response = service.setTicketId(limit);
            return Promise.resolve({ message: MessageConstants.RENEWAL_NOTICE_MESSAGE.PROCESS_INITIATED, status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendRnToItms(productType: string, query: RenewalNoticeRequestQueryDto) {
        try {
            const service = this.getService(productType);
            const limit =
                query?.limit > 0 ? query.limit : Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PROCESSING_LIMIT;
            const response = service.sendRnToItms(limit);
            return Promise.resolve({ message: MessageConstants.RENEWAL_NOTICE_MESSAGE.PROCESS_INITIATED, status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async sendRnToLmw(productType: string, query: RenewalNoticeRequestQueryDto) {
        try {
            const service = this.getService(productType);
            const limit =
                query?.limit > 0 ? query.limit : Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PROCESSING_LIMIT;
            const response = service.sendRnToLmw(limit);
            return Promise.resolve({ message: MessageConstants.RENEWAL_NOTICE_MESSAGE.PROCESS_INITIATED, status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async setPolicyNumberForSplittedPdf(query: RenewalNoticeRequestQueryDto) {
        try {
            const limit =
                query?.limit > 0 ? query.limit : Constants.RENEWAL_NOTICE_CONSTANTS.RENEWAL_NOTICE_PROCESSING_LIMIT;
            await this.renewalNoticeMotorService.setPolicyNumberForSplittedPdf(limit);
            return Promise.resolve({ message: MessageConstants.RENEWAL_NOTICE_MESSAGE.PROCESS_INITIATED, status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async updateSplittedPdfs(body: any) {
        try {
            await this.renewalNoticeMotorService.updateSplittedPdfs(body);
            return Promise.resolve({ message: MessageConstants.RENEWAL_NOTICE_MESSAGE.PROCESS_INITIATED, status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async insertSplittedPdfs(body: ISplitRnData) {
        try {
            await this.renewalNoticeMotorService.insertSplittedPdfs(body);
            return Promise.resolve({ message: MessageConstants.RENEWAL_NOTICE_MESSAGE.PROCESS_INITIATED, status: 200 });
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS009", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async markStuckRenewalNoticesAsFailed() {
        try {
            const time = moment().subtract("30", "minute");
            const condition = {
                updatedAt: { $lte: time },
                status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.IN_PROGRESS,
                cron_code: { $ne: -1 },
                // retry: { $ne: 4 },
            };
            const updateObj = { status: Constants.RENEWAL_NOTICE_UPLOAD_MASTER_STATUS.FAILURE };
            const updatedResp: any = await this.renewalNoticeRepository.updateMany(condition, updateObj);
            const stuckSheetResp: any = await this.renewalNoticeSheetUploaderService.markStuckSheetEntriesAsFailed(
                time.toDate(),
            );
            const masterModifiedCount = updatedResp?.modifiedCount ?? updatedResp?.nModified ?? 0;
            const sheetModifiedCount = stuckSheetResp?.modifiedCount ?? stuckSheetResp?.nModified ?? 0;
            return {
                message: `${masterModifiedCount} docs updated from in progress to Failed, ${sheetModifiedCount} stuck sheet rows marked as failed`,
            };
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNCFS010", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
