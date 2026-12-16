import { Inject, Injectable, Param } from "@nestjs/common";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { DialerCustomerRepository } from "../repositories/dialerCustomer.repository";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { CustomerPushToDialerDto, DealerPushToDealerDto, DialerBodyDto, SendEmailDto } from "../dto/dialer.dto";
import { IDialerData, IDialerLeadApiData, IExcelInputData, IItmsData, InputDto } from "../interfaces/dialer.interface";
import path from "path";
import * as xlsx from "xlsx";
import documentServiceUpload from "src/lib/documentServiceUtility.lib";
import { Constants } from "src/config/constants/constants";
import { DialerFileRepository } from "../repositories/dialerFile.repository";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { DialerDealerRepository } from "../repositories/dialerDealer.repository";
import { EncryptionService } from "src/core/common/services/encryption.service";
import moment = require("moment-timezone");
import ItmsApiV1Service from "src/core/common/services/itmsV1ApiService";
import ItmsPmsAPIService from "src/core/common/services/itmsPmsAPI.service";
import { FileWriterUtilityService } from "src/lib/fileWriterUtility";
import { DialerCustomerDocumet } from "../schema/dialerCustomer.schema";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { DialerDealerDocumet } from "../schema/dialerDealer.schema";

@Injectable()
export class DialerService {
    constructor(
        private dialerCustomerRepository: DialerCustomerRepository,
        private dialerDealerRepository: DialerDealerRepository,
        private dialerFileRepository: DialerFileRepository,
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
        private readonly encryptionService: EncryptionService,
        private readonly itmsV1Service: ItmsApiV1Service,
        private readonly itmsPmsApiService: ItmsPmsAPIService,
        private readonly documentService: DocumentAPIService,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async uploadDialerLead(reqData: InputDto<DialerBodyDto, Express.Multer.File>) {
        try {
            if (!reqData || !reqData.file) {
                throw ResponseFormatter.getFormattedError("DS001", MessageConstants.FILE_NOT_FOUND);
            }
            const dataFile = reqData.file;
            const body = reqData.body;

            const fileExtension = path.extname(reqData.file.originalname);
            if (fileExtension !== ".xlsx" && fileExtension !== ".xls") {
                throw ResponseFormatter.getFormattedError("DS002", MessageConstants.INCORRECT_FILE_FORMAT);
            }

            const curr_doc_id: string = await documentServiceUpload(dataFile);
            const excelData: IExcelInputData[] = await this.validationCheck(dataFile.buffer, body);
            await this.saveData(excelData, curr_doc_id, reqData.file.originalname, body);
            return { message: "Data Saved", status: 200 };
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    public async validationCheck(fileBuffer: Buffer, body: DialerBodyDto) {
        try {
            const workbook = xlsx.read(fileBuffer, { type: "buffer" });
            const sheetName = workbook.SheetNames[0]; // Assuming the data is in the first sheet
            const sheet = workbook.Sheets[sheetName];
            const data: IExcelInputData[] = xlsx.utils.sheet_to_json(sheet);
            const rowData: string[] = xlsx.utils.sheet_to_json(sheet, { header: 1 })[0] as string[];

            const expectedHeaders = [`${Constants.AUTOMATE_DIALER_CONSTANT.EXCEL_HEADERS.REQUSET_ID}`];

            const headersExist = expectedHeaders.every((header) => rowData.includes(header));
            if (!headersExist) {
                throw ResponseFormatter.getFormattedError("DS004", MessageConstants.VALIDATION_ERROR);
            }
            return data;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    public async saveData(data: IExcelInputData[], curr_doc_id: string, fileName: string, body: DialerBodyDto) {
        try {
            const insertArray: IDialerData[] = [];
            const dialerFileData = {
                doc_id: curr_doc_id,
                is_notified: false,
                customer_list_id: body.customer_list_id,
                dealer_list_id: body.dealer_list_id,
                file_name: fileName,
            };

            const dialerFileRecord: any = await this.dialerFileRepository.create(dialerFileData);

            data.forEach((item: Record<string, any>) => {
                const newItem = {
                    itms_ticket_id: item[`${Constants.AUTOMATE_DIALER_CONSTANT.EXCEL_HEADERS.REQUSET_ID}`],
                    first_name: "",
                    last_name: "",
                    phone_number: "",
                    email: "",
                    stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UNPICKED,
                    status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.NEW,
                    file_doc_id: dialerFileRecord._id,
                    lob: body.lob,
                    source: body.source,
                    customer_list_id: body.customer_list_id,
                    dealer_list_id: body.dealer_list_id,
                };
                insertArray.push(newItem);
            });

            const saveResponse = await this.dialerCustomerRepository.create(insertArray);
            return Promise.resolve(saveResponse);
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(e)),
            );
        }
    }

    private logHeap(label: string): void {
        try {
            const mem = process.memoryUsage();
            this.logger.info(`HEAP_MONITOR [${label}]`, {
                heapUsed: `${Math.round(mem.heapUsed / 1024 / 1024)}MB`,
                heapTotal: `${Math.round(mem.heapTotal / 1024 / 1024)}MB`,
                rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
            });
        } catch (e) {
            // diagnostic logging must never disrupt the calling flow
        }
    }

    async updateCustomerLeads(reqQuery: CustomerPushToDialerDto) {
        try {
            this.logHeap("dialer:updateCustomerLeads:start");
            let findQuery: any = {
                stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UNPICKED,
                ...(reqQuery.lob && { lob: reqQuery.lob }),
                status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.NEW,
            };
            const limit = +reqQuery?.limit || 20;
            if (reqQuery.itmsTicketId) {
                findQuery = {};
                findQuery.itms_ticket_id = reqQuery.itmsTicketId;
            }

            const projection = {
                itms_ticket_id: 1,
                customer_list_id: 1,
                lob: 1,
                source: 1,
                dealer_list_id: 1,
                file_doc_id: 1,
            };
            const leads = await this.dialerCustomerRepository.find(findQuery, projection, {
                limit,
                sortOptions: { _id: -1 },
            });
            for (const lead of leads) {
                try {
                    let itmsLead;
                    if (lead.lob === Constants.PRODUCT_TYPE_MAPPING.motor) {
                        itmsLead = await this.fetchMotorLeadDetailsFromItms(lead);
                    } else {
                        itmsLead = await this.fetchHealthLeadDetailsFromItms(lead);
                    }
                    let decryptObj: any = {
                        phone_number: itmsLead.mobile || itmsLead.custMobile,
                        email: itmsLead.custEmail || itmsLead.email,
                    };
                    decryptObj = await this.encryptionService.getDecrypt(decryptObj, String(lead.itms_ticket_id));
                    const updateObj = {
                        first_name: itmsLead.custFirstName || itmsLead.name,
                        last_name: itmsLead.custLastName,
                        phone_number: decryptObj.phone_number,
                        email: decryptObj.email,
                        stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UPDATE_DETAILS,
                        status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.IN_PROCESS,
                        dealer_gcd_code: itmsLead.dealerGcdId,
                    };
                    await this.dialerCustomerRepository.update(lead._id, updateObj);
                    if (lead?.source?.toUpperCase() === Constants.businessSource.B2B && itmsLead.dealerGcdId) {
                        await this.pushToDealerDb(lead, itmsLead);
                    }
                } catch (error) {
                    const detail =
                        JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
                    this.dialerCustomerRepository.update(lead._id, {
                        stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                        error: detail,
                        status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                    });
                    continue;
                }
            }
            this.logHeap("dialer:updateCustomerLeads:end");
            return { status: 200, message: "Leads Details Updated Successfully" };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS007", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async fetchMotorLeadDetailsFromItms(lead: IDialerData) {
        try {
            const filters = { requestedId: lead.itms_ticket_id, isRenewal: 1 };
            // const itmsResponse = await this.itmsV1Service.findTicketDetailsViaItms(Constants.MODULE_NAMES.DIALER, filters);
            // if (itmsResponse.tickets?.length === 0) {
            //     throw ResponseFormatter.getFormattedError("DS008", "Failed at fetching details from ITMS");
            // }
            const itmsResponse = await this.itmsPmsApiService.getMotorPolicylist(
                Constants.MODULE_NAMES.DIALER,
                filters,
            );

            if (itmsResponse.length === 0) {
                throw ResponseFormatter.getFormattedError("DS008", "Failed at fetching details from ITMS");
            }
            return Promise.resolve(itmsResponse[0]);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS009", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async fetchHealthLeadDetailsFromItms(lead: IDialerData) {
        try {
            const filters = `{"ticketId":"${lead.itms_ticket_id}","isRenewal":1}`;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.HEALTH_FETCH_DETAILS.URL +
                    "?filters=" +
                    filters,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.PMS_SERVICE.SERVICE.HEALTH_FETCH_DETAILS.API_NAME,
                headers: Constants.THIRD_PARTY_SERVICE_URL.ITMS_V1_SERVICE.HEADERS,
                leadId: String(lead.itms_ticket_id),
            };

            const itmsResponse = await this.thirdPartyUtility.get2(params);
            if (itmsResponse?.count < 3) {
                throw ResponseFormatter.getFormattedError("DS0010", "Failed at fetching details from ITMS");
            }
            return Promise.resolve(itmsResponse.records[0]);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0011", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async pushCustomerLeads(reqQuery: CustomerPushToDialerDto) {
        try {
            this.logHeap("dialer:pushCustomerLeads:start");
            let findQuery: any = {
                stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UPDATE_DETAILS,
                ...(reqQuery.lob && { lob: reqQuery.lob }),
                status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.IN_PROCESS,
            };
            const limit = +reqQuery?.limit || 20;
            if (reqQuery.itmsTicketId) {
                findQuery = {};
                findQuery.itms_ticket_id = reqQuery.itmsTicketId;
            }

            const projection = {
                _id: 1,
                itms_ticket_id: 1,
                customer_list_id: 1,
                lob: 1,
                source: 1,
                dealer_list_id: 1,
                first_name: 1,
                last_name: 1,
                phone_number: 1,
                email: 1,
                dealer_gcd_code: 1,
            };
            const leads = await this.dialerCustomerRepository.find(findQuery, projection, {
                limit,
                sortOptions: { _id: -1 },
            });
            if (!leads || !leads.length) {
                return { message: "No lead to push", status: 200 };
            }
            const leadsArray = [];
            const itmsArray = [];
            for (const lead of leads) {
                let dealerMobile;

                try {
                    const findOptions = {
                        sortOptions: {
                            _id: -1,
                        },
                    };
                    let dealerData: any = await this.dialerDealerRepository.findOne(
                        { gcd_code: lead?.dealer_gcd_code },
                        findOptions,
                    );
                    dealerMobile = dealerData?.phone_number;

                    if (!dealerMobile) {
                        dealerData = await this.getDealerDetails({
                            gcd_code: lead?.dealer_gcd_code,
                        });
                        dealerMobile = dealerData.mobile;
                    }
                } catch (err) {
                    this.logger.error("Dealer Fetching Api failed...");
                }

                if (dealerMobile && dealerMobile === lead.phone_number) {
                    const updateObj = {
                        stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                        error: MessageConstants.DIALER_SAME_DEALER_CUSTOMER_PHONE,
                        status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                    };

                    await this.dialerCustomerRepository.update(lead._id, updateObj);
                    continue;
                }

                const leadDataFormat = await this.formatDialerLeadData(lead);
                leadsArray.push(leadDataFormat);
                itmsArray.push(lead.itms_ticket_id);
            }
            try {
                const addLeadsToCloudDialer = await this.addMultiLeadToCloudDialer(leadsArray);
                for (const leadKey in addLeadsToCloudDialer) {
                    if (addLeadsToCloudDialer[leadKey]) {
                        const lead = addLeadsToCloudDialer[leadKey];

                        if (!lead.success && lead.message?.toUpperCase().includes("DNC")) {
                            const { success, message, data } = await this.addSingleLeadToCloudDialer(
                                lead.data?.vicidial_list,
                            );
                            Object.assign(lead, { success, message });
                        }
                        const conditionObj = {
                            itms_ticket_id: lead?.data.vicidial_list?.vendor_lead_code,
                            customer_list_id: lead?.data?.vicidial_list?.list_id,
                        };
                        const updateObj = {
                            stage: lead?.success
                                ? Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.SUCCESS
                                : Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                            status: lead?.success
                                ? Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.SUCCESS
                                : Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                            ...(!lead?.success && { error: lead?.message }),
                        };
                        await this.dialerCustomerRepository.updateMany(conditionObj, updateObj);
                    }
                }
            } catch (error) {
                const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
                this.dialerCustomerRepository.updateMany(
                    { itms_ticket_id: { $in: itmsArray } },
                    {
                        stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                        error: detail,
                        status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                    },
                );
                return Promise.reject(
                    ResponseFormatter.getFormattedError("DS0012", MessageConstants.INTERNAL_ERROR, detail),
                );
            }
            this.logHeap("dialer:pushCustomerLeads:end");
            return { status: 200, message: "Leads Details Updated Successfully" };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0013", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async pushToDealerDb(lead: IDialerData, itmsLead: IItmsData) {
        try {
            const searchCondition = {
                gcd_code: itmsLead.dealerGcdId,
                file_doc_id: lead.file_doc_id,
            };

            const existingRecord = await this.dialerDealerRepository.findOne(searchCondition);

            if (existingRecord) return Promise.resolve({ status: 200 });

            const dialerData = {
                gcd_code: itmsLead.dealerGcdId,
                dealer_id: itmsLead.dealerId || -1,
                first_name: itmsLead.dealerFirstName || "",
                last_name: itmsLead.dealerLastName || "",
                email: "",
                phone_number: "",
                file_doc_id: lead.file_doc_id,
                lob: lead.lob,
                dealer_list_id: lead.dealer_list_id,
                source: lead.source,
                stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UNPICKED,
                status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.NEW,
            };

            await this.dialerDealerRepository.create(dialerData);

            return Promise.resolve({ status: 200 });
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0014", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async updateDealerLeads(reqQuery: CustomerPushToDialerDto) {
        try {
            let findQuery: any = {
                stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UNPICKED,
                status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.NEW,
                ...(reqQuery.lob && { lob: reqQuery.lob }),
            };
            const limit = +reqQuery?.limit || 20;
            if (reqQuery.itmsTicketId) {
                findQuery = {};
                findQuery.itms_ticket_id = reqQuery.itmsTicketId;
            }

            const projection = { gcd_code: 1, dealer_list_id: 1, lob: 1, source: 1, file_doc_id: 1 };
            const leads = await this.dialerDealerRepository.find(findQuery, projection, {
                limit,
                sortOptions: { _id: -1 },
            });
            for (const lead of leads) {
                try {
                    const dealerDetails = await this.getDealerDetails(lead);

                    const updateObj = {
                        dealer_id: dealerDetails.dealer_id,
                        phone_number: dealerDetails.mobile,
                        email: dealerDetails.email,
                        stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UPDATE_DETAILS,
                        status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.IN_PROCESS,
                    };

                    await this.dialerDealerRepository.update(lead._id, updateObj);
                } catch (error) {
                    const detail =
                        JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
                    this.dialerDealerRepository.update(lead._id, {
                        stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                        error: detail,
                        status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                    });
                    continue;
                }
            }
            return { status: 200, message: "Leads Details Updated Successfully" };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0015", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async getDealerDetails(lead: IDialerData) {
        try {
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.CPS_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.CPS_SERVICE.SERVICE.DEALER_DETAILS.URL +
                    "?gcd_code=" +
                    lead.gcd_code,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.CPS_SERVICE.SERVICE.DEALER_DETAILS.API_NAME,
                leadId: lead.gcd_code,
            };

            const dealerDetails = await this.thirdPartyUtility.get2(params);
            if (!dealerDetails?.data?.data || !dealerDetails?.data?.data[0]) {
                throw ResponseFormatter.getFormattedError("DS0025", "Failed at fetching Dealer details");
            }
            return Promise.resolve(dealerDetails?.data?.data[0]);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0016", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async pushDealerLeads(reqQuery: DealerPushToDealerDto) {
        try {
            this.logHeap("dialer:pushDealerLeads:start");
            let findQuery: any = {
                stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UPDATE_DETAILS,
                status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.IN_PROCESS,
            };
            const limit = +reqQuery?.limit || 20;
            if (reqQuery.gcd_code) {
                findQuery = {};
                findQuery.gcd_code = reqQuery.gcd_code;
            }

            const projection = {
                dealer_id: 1,
                gcd_code: 1,
                lob: 1,
                source: 1,
                dealer_list_id: 1,
                first_name: 1,
                last_name: 1,
                phone_number: 1,
                email: 1,
            };
            const leads = await this.dialerDealerRepository.find(findQuery, projection, {
                limit,
                sortOptions: { _id: -1 },
            });
            const leadsArray = [];
            const dealerIdArray = [];
            if (!leads || !leads.length) {
                return { message: "No lead to push", status: 200 };
            }
            for (const lead of leads) {
                const leadDataFormat = await this.formatDialerLeadData(lead);
                leadsArray.push(leadDataFormat);
                dealerIdArray.push(lead.dealer_id);
            }
            try {
                const addLeadsToCloudDialer = await this.addMultiLeadToCloudDialer(leadsArray);
                for (const leadKey in addLeadsToCloudDialer) {
                    if (addLeadsToCloudDialer[leadKey]) {
                        const lead = addLeadsToCloudDialer[leadKey];

                        if (!lead?.success && lead?.message?.toUpperCase().includes("DNC")) {
                            const { success, message, data } = await this.addSingleLeadToCloudDialer(
                                lead?.data?.vicidial_list,
                            );
                            Object.assign(lead, { success, message });
                        }
                        const conditionObj = {
                            gcd_code: lead?.data.vicidial_list?.vendor_lead_code,
                            dealer_list_id: lead?.data?.vicidial_list?.list_id,
                        };
                        const updateObj = {
                            stage: lead?.success
                                ? Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.SUCCESS
                                : Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                            status: lead?.success
                                ? Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.SUCCESS
                                : Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                            ...(!lead?.success && { error: lead?.message }),
                        };
                        await this.dialerDealerRepository.updateMany(conditionObj, updateObj);
                    }
                }
            } catch (error) {
                const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
                this.dialerDealerRepository.updateMany(
                    { dealer_id: { $in: dealerIdArray } },
                    {
                        stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                        error: detail,
                        status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                    },
                );
                return Promise.reject(
                    ResponseFormatter.getFormattedError("DS0017", MessageConstants.INTERNAL_ERROR, detail),
                );
            }
            this.logHeap("dialer:pushDealerLeads:end");
            return { status: 200, message: "Leads Details Updated Successfully" };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0018", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async formatDialerLeadData(lead: IDialerData) {
        try {
            const dialerData: IDialerLeadApiData = {
                email: lead.email,
                phone_number: lead.phone_number,
                first_name: lead.first_name,
                last_name: lead.last_name,
                vendor_lead_code: lead.itms_ticket_id || lead.gcd_code,
                source_id: lead.source,
                list_id: lead.customer_list_id || lead.dealer_list_id,
                postal_code: "+91",
                title: "",
                rank: "",
            };
            return Promise.resolve(dialerData);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0019", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async addMultiLeadToCloudDialer(leadDataArray: IDialerLeadApiData[]) {
        try {
            const query = Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.AUTH_KEYS;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                url: `${
                    Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.SERVICE.ADD_LEADS.URL
                }?function=${query.FUNCTION}&source=${query.SOURCE}&user=${query.USER}&pass=${
                    query.PASS
                }&multi_leads=${encodeURIComponent(JSON.stringify(leadDataArray))}`,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.SERVICE.ADD_LEADS.API_NAME,
                leadId: "-1",
            };
            const dialerResponse = await this.thirdPartyUtility.get2(params);
            return Promise.resolve(dialerResponse);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0020", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async addSingleLeadToCloudDialer(leadData: IDialerLeadApiData) {
        try {
            const query = Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.AUTH_KEYS;
            const params: ThirdPartyGetDto = {
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                url: `${
                    Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.SERVICE.ADD_LEADS.URL
                }?function=${query.SINGLE_FUNCTION}&source=${query.SOURCE}&user=${query.USER}&pass=${
                    query.PASS
                }&dnc_check=N&phone_number=${leadData.phone_number}&email=${leadData.email}&first_name=${
                    leadData.first_name
                }&last_name=${leadData.last_name}&vendor_lead_code=${leadData.vendor_lead_code}&source_id=${
                    leadData.source_id
                }&list_id=${leadData.list_id}}`,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.DIALER_SERVICE.SERVICE.ADD_LEADS.API_NAME,
                leadId: String(leadData.vendor_lead_code),
            };
            const dialerResponse = await this.thirdPartyUtility.get2(params);
            return Promise.resolve(dialerResponse);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0028", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    async notify(reqQuery: SendEmailDto) {
        try {
            const findQuery = {
                is_notified: false,
                ...(reqQuery.doc_id && { doc_id: reqQuery.doc_id }),
            };
            const limit = +reqQuery.limit || 20;
            const projection = { _id: 1, file_name: 1, customer_list_id: 1, dealer_list_id: 1, doc_id: 1 };
            const fileDetails = await this.dialerFileRepository.find(findQuery, projection, {
                limit,
                sortOptions: { _id: -1 },
            });
            for (const file of fileDetails) {
                const fullfilledStage = [
                    Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UNPICKED,
                    Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.UPDATE_DETAILS,
                ];
                const inCompleteFileCondition = {
                    stage: { $in: fullfilledStage },
                    file_doc_id: file._id,
                };
                const [inCompleteCustomerLead, inCompleteDealerLead] = await Promise.all([
                    this.dialerCustomerRepository.countDocuments(inCompleteFileCondition),
                    this.dialerDealerRepository.countDocuments(inCompleteFileCondition),
                ]);

                if (!inCompleteCustomerLead && !inCompleteDealerLead) {
                    const [customerSheetUrl, dialerSheetUrl, access_id] = await Promise.all([
                        this.prepareCustomerSheetUrl(file._id),
                        await this.prepareDialerSheetUrl(file._id),
                        this.documentService.getDocumentIdsAccessToken(
                            Constants.MODULE_NAMES.DIALER,
                            file.doc_id,
                            file._id,
                        ),
                    ]);

                    const sendMail = await this.sendMail(
                        access_id[0],
                        file.file_name,
                        file._id,
                        customerSheetUrl,
                        dialerSheetUrl,
                    );
                    if (sendMail) {
                        const updateObj = {
                            is_notified: true,
                            notified_date: moment().format("YYYY-MM-DD"),
                        };
                        this.dialerFileRepository.update(file._id, updateObj);
                    }
                }
            }
            return { message: "Mail Sent Successfully", status: 200 };
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0021", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async sendMail(
        access_id: string,
        sheet_name: string,
        doc_id: string,
        customer_sheet_url?: string,
        dialer_sheet_url?: string,
    ) {
        try {
            const emails = Constants.AUTOMATE_DIALER_CONSTANT.SHARE_SHEET_EMAIL_IDS;
            const data = {
                to: JSON.stringify(emails),
                template_name: Constants.AUTOMATE_DIALER_CONSTANT.REPORT_TEMPLATE,
                template_variable: JSON.stringify({
                    SHEET_LINK:
                        Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                        Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                        access_id,
                    SHEET_NAME: sheet_name,
                    CUSTOMER_SHEET: customer_sheet_url,
                    DIALER_SHEET: dialer_sheet_url,
                }),
                subject_variable: JSON.stringify({
                    SHEET_NAME: sheet_name,
                }),
                reference_type: Constants.AUTOMATE_DIALER_CONSTANT.REFERENCY_TYPE,
            };

            const requestParams: ThirdPartyPostDto = {
                apiName: Constants.THIRD_PARTY_SERVICE_URL.COMMUNICATION_SERVICE.SERVICE.SEND_MAIL.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.COMMUNICATION_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.COMMUNICATION_SERVICE.SERVICE.SEND_MAIL.URL,
                headers: Constants.THIRD_PARTY_SERVICE_URL.COMMUNICATION_SERVICE.HEADERS,
                body: data,
                leadId: doc_id,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };
            const response = await this.thirdPartyUtility.post2(requestParams);
            return Promise.resolve(response);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0024", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async prepareCustomerCsvData(customerLeads: DialerCustomerDocumet[]) {
        try {
            const csvData = [];

            const headers: any = Constants.AUTOMATE_DIALER_CONSTANT.CUSTOMER_SHEET_HEADERS;

            csvData.push(headers);

            for (const lead of customerLeads) {
                const dataObj = {
                    itms_ticket_id: lead?.itms_ticket_id,
                    customer_name: lead?.first_name + lead?.last_name,
                    status: lead?.status,
                    file_doc_id: lead?.file_doc_id,
                    lob: lead?.lob,
                    source: lead?.source,
                    customer_list_id: lead?.customer_list_id,
                    dealer_list_id: lead?.dealer_list_id,
                    error: lead?.error || "",
                    mobile:
                        lead?.stage === Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED
                            ? lead?.phone_number
                            : "",
                };
                csvData.push(dataObj);
            }

            return Promise.resolve(csvData);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0027", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async prepareCustomerSheetUrl(fileId: string): Promise<string> {
        try {
            const customerLeads: DialerCustomerDocumet[] = await this.dialerCustomerRepository.find({
                file_doc_id: fileId,
            });
            const csvData = await this.prepareCustomerCsvData(customerLeads);

            const csvDataObj = {
                Table: csvData,
                Data: csvData,
            };
            const fileGeneratingOptions = {
                skipHeader: true,
            };

            const fileName = Constants.AUTOMATE_DIALER_CONSTANT.CUSTOMER_SHEET_NAME + "_customer.xlsx";

            await FileWriterUtilityService.generateCsv(
                csvDataObj,
                Constants.DOWNLOAD_PATH,
                fileName,
                fileGeneratingOptions,
            );

            const docUploadObj = {
                filePath: Constants.DOWNLOAD_PATH + fileName,
                fileName,
                fileExt: ".xlsx",
            };

            const documentId = await this.documentService.docServiceUpload(
                Constants.MODULE_NAMES.DIALER,
                docUploadObj,
                "",
            );
            const documentAccessToken = await this.documentService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.COMMUNICATION,
                documentId,
                "",
            );
            const attachmentUrl: string =
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                documentAccessToken;
            return Promise.resolve(attachmentUrl);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0026", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async prepareDialerSheetUrl(fileId: string): Promise<string> {
        try {
            const dealerLeads: DialerCustomerDocumet[] = await this.dialerDealerRepository.find({
                file_doc_id: fileId,
            });
            const csvData = await this.prepareDealerCsvData(dealerLeads);

            const csvDataObj = {
                Table: csvData,
                Data: csvData,
            };
            const fileGeneratingOptions = {
                skipHeader: true,
            };

            const fileName = Constants.AUTOMATE_DIALER_CONSTANT.CUSTOMER_SHEET_NAME + "_dealer.xlsx";

            await FileWriterUtilityService.generateCsv(
                csvDataObj,
                Constants.DOWNLOAD_PATH,
                fileName,
                fileGeneratingOptions,
            );

            const docUploadObj = {
                filePath: Constants.DOWNLOAD_PATH + fileName,
                fileName,
                fileExt: ".xlsx",
            };

            const documentId = await this.documentService.docServiceUpload(
                Constants.MODULE_NAMES.DIALER,
                docUploadObj,
                "",
            );
            const documentAccessToken = await this.documentService.getDocumentIdsAccessToken(
                Constants.MODULE_NAMES.COMMUNICATION,
                documentId,
                "",
            );
            const attachmentUrl: string =
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
                Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.GET_DOCUMENT.URL +
                documentAccessToken;
            return Promise.resolve(attachmentUrl);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0023", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }

    public async prepareDealerCsvData(customerLeads: DialerDealerDocumet[]) {
        try {
            const csvData = [];

            const headers: any = Constants.AUTOMATE_DIALER_CONSTANT.DEALER_SHEET_HEADERS;

            csvData.push(headers);

            for (const lead of customerLeads) {
                const dataObj = {
                    gcd_code: lead?.gcd_code,
                    status: lead?.status,
                    file_doc_id: lead?.file_doc_id,
                    dealer_list_id: lead?.dealer_list_id,
                    error: lead?.error || "",
                    mobile:
                        lead?.stage === Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED
                            ? lead?.phone_number
                            : "",
                };
                csvData.push(dataObj);
            }

            return Promise.resolve(csvData);
        } catch (error) {
            const detail = JSON.stringify(error) === "{}" ? JSON.stringify(error.message) : JSON.stringify(error);
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("DS0022", MessageConstants.INTERNAL_ERROR, detail),
            );
        }
    }
}
