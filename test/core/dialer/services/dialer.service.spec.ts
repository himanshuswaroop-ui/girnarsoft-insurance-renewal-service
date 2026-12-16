import { Test, TestingModule } from "@nestjs/testing";
import { DialerService } from "../../../../src/core/dialer/services/dialer.service";
import { DialerCustomerRepository } from "../../../../src/core/dialer/repositories/dialerCustomer.repository";
import { DialerDealerRepository } from "../../../../src/core/dialer/repositories/dialerDealer.repository";
import { EncryptionService } from "../../../../src/core/common/services/encryption.service";
import { ResponseFormatter } from "../../../../src/lib/responseFormatter.lib";
import { MessageConstants } from "../../../../src/config/constants/message.constants";
import { ThirdPartyApiLogService } from "../../../../src/common/outboundLog/thirdPartyApilog.service";
import { ThirdPartyUtility } from "../../../../src/lib/thirdPartyUtility.lib";
import { Constants } from "../../../../src/config/constants/constants";
import {
    IDialerData,
    IDialerLeadApiData,
    IExcelInputData,
    IItmsData,
    InputDto,
} from "../../../../src/core/dialer/interfaces/dialer.interface";
import {
    decryptedData,
    dialerCustomerData,
    dialerUploadMockReqData,
    fileSchemaData,
    formatDialerData,
    itmsLead,
    reqQuery,
} from "../../../config/constants/dialerMockData";
import { DialerBodyDto } from "../../../../src/core/dialer/dto/dialer.dto";
import { DialerFileRepository } from "../../../../src/core/dialer/repositories/dialerFile.repository";

describe("DialerService", () => {
    let service: DialerService;
    let dialerCustomerRepository: DialerCustomerRepository;
    let dialerDealerRepository: DialerDealerRepository;
    let dialerFileRepository: DialerFileRepository;
    let encryptionService: EncryptionService;
    let thirdPartyUtility: ThirdPartyUtility;
    let thirdPartyApiLogService: ThirdPartyApiLogService;

    beforeEach(async () => {
        try {
            const module: TestingModule = await Test.createTestingModule({
                providers: [
                    DialerService,
                    {
                        provide: DialerCustomerRepository,
                        useValue: {
                            find: jest.fn(),
                            create: jest.fn(),
                            update: jest.fn(),
                            updateMany: jest.fn(),
                            countDocuments: jest.fn(),
                        },
                    },
                    {
                        provide: DialerDealerRepository,
                        useValue: {
                            create: jest.fn(),
                            update: jest.fn(),
                            countDocuments: jest.fn(),
                        },
                    },
                    {
                        provide: DialerFileRepository,
                        useValue: {
                            create: jest.fn(),
                            update: jest.fn(),
                            find: jest.fn(),
                            countDocuments: jest.fn(),
                        },
                    },
                    {
                        provide: EncryptionService,
                        useValue: {
                            getDecrypt: jest.fn(),
                        },
                    },
                    {
                        provide: ThirdPartyUtility,
                        useValue: {}, // Mock ThirdPartyUtility with an empty object or specific methods you need for the test
                    },
                    {
                        provide: ThirdPartyApiLogService,
                        useValue: {}, // Mock ThirdPartyUtility with an empty object or specific methods you need for the test
                    },
                ],
            }).compile();

            service = module.get<DialerService>(DialerService);
            dialerCustomerRepository = module.get<DialerCustomerRepository>(DialerCustomerRepository);
            dialerDealerRepository = module.get<DialerDealerRepository>(DialerDealerRepository);
            dialerFileRepository = module.get<DialerFileRepository>(DialerFileRepository);
            encryptionService = module.get<EncryptionService>(EncryptionService);
        } catch (e) {
            console.log("inside erorr->", e);
        }
    });

    it("should be defined", () => {
        expect(service).toBeDefined();
    });

    describe("uploadDialerLead", () => {
        it("should throw an error when the file is not provided", async () => {
            await expect(service.uploadDialerLead(null)).rejects.toEqual(
                ResponseFormatter.getFormattedError("DS001", MessageConstants.FILE_NOT_FOUND),
            );
        });

        it("should throw an error when validation fails", async () => {
            const mockBuffer = Buffer.from("some data");
            const reqData: InputDto<DialerBodyDto, Express.Multer.File> = dialerUploadMockReqData as any;

            // Mock validation to throw an error
            jest.spyOn(service, "validationCheck").mockRejectedValue(
                ResponseFormatter.getFormattedError("DS004", "Validation failed"),
            );

            await expect(service.uploadDialerLead(reqData)).rejects.toEqual(
                ResponseFormatter.getFormattedError("DS004", "Validation failed"),
            );
        });

        it("should handle internal errors", async () => {
            const reqData: InputDto<DialerBodyDto, Express.Multer.File> = dialerUploadMockReqData as any;
            jest.spyOn(service, "validationCheck").mockResolvedValue([{ itmsTicketId: 122 }, { itmsTicketId: 124 }]);
            // Mocking an error in saveData
            jest.spyOn(service, "saveData").mockRejectedValue(new Error("Some internal error"));

            await expect(service.uploadDialerLead(reqData)).rejects.toEqual(
                ResponseFormatter.getFormattedError(
                    "DS003",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(new Error("Some internal error")),
                ),
            );
        });
    });

    describe("updateCustomerLeads", () => {
        it("should successfully update customer leads", async () => {
            const reqQuery = {
                lob: "motor",
                limit: 5,
                itmsTicketId: 212,
            };

            const dialerData: IDialerData = dialerCustomerData as any;
            const leads = [
                { _id: "leadId1", itms_ticket_id: "ticketId1" },
                { _id: "leadId2", itms_ticket_id: "ticketId2" },
            ];

            // Mock methods
            jest.spyOn(dialerCustomerRepository, "find").mockResolvedValue(leads as any);
            jest.spyOn(service, "fetchMotorLeadDetailsFromItms").mockResolvedValue(itmsLead);
            jest.spyOn(encryptionService, "getDecrypt").mockResolvedValue(decryptedData);
            jest.spyOn(dialerCustomerRepository, "update").mockResolvedValue(dialerData as any);
            jest.spyOn(service, "pushToDealerDb").mockResolvedValue(dialerData as any);

            const result = await service.updateCustomerLeads(reqQuery);

            expect(result).toEqual({ status: 200, message: "Leads Details Updated Successfully" });
            expect(dialerCustomerRepository.find).toHaveBeenCalledTimes(1);
            expect(dialerCustomerRepository.update).toHaveBeenCalledTimes(2);
        });

        it("should update lead status to failed if an error occurs", async () => {
            const leads = [{ _id: "leadId1", itms_ticket_id: "ticketId1" }];
            const dialerData: IDialerData = dialerCustomerData as any;

            // Mock methods
            jest.spyOn(dialerCustomerRepository, "find").mockResolvedValue(leads as any);
            jest.spyOn(service, "fetchMotorLeadDetailsFromItms").mockRejectedValue(
                new Error("Failed to fetch ITMS lead"),
            );
            jest.spyOn(dialerCustomerRepository, "update").mockResolvedValue(dialerData as any);

            await service.updateCustomerLeads(reqQuery);

            expect(dialerCustomerRepository.update).toHaveBeenCalledWith("leadId1", {
                stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                error: '{"code":"DS0011","message":"Internal Error","detail":"\\"this.thirdPartyUtility.get2 is not a function\\"","displayMessage":"Internal Error"}',
                status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
            });
        });

        it("should override the findQuery if itmsTicketId is provided", async () => {
            const leads = [{ _id: "leadId1", itms_ticket_id: 123 }];
            const dialerData: IDialerData = dialerCustomerData as any;
            const itmsLead = {
                mobile: "9876543210",
                emailId: "test@example.com",
                firstName: "John",
                lastName: "Doe",
            };

            // Mock methods
            jest.spyOn(dialerCustomerRepository, "find").mockResolvedValue(leads as any);
            jest.spyOn(service, "fetchMotorLeadDetailsFromItms").mockResolvedValue(itmsLead);
            jest.spyOn(encryptionService, "getDecrypt").mockResolvedValue(decryptedData);
            jest.spyOn(dialerCustomerRepository, "update").mockResolvedValue(dialerData as any);
            jest.spyOn(service, "pushToDealerDb").mockResolvedValue(dialerData as any);

            await service.updateCustomerLeads(reqQuery);

            // Check if the query was overridden
            expect(dialerCustomerRepository.find).toHaveBeenCalledWith(
                { itms_ticket_id: reqQuery.itmsTicketId },
                expect.anything(),
                expect.anything(),
            );
        });
    });

    describe("pushCustomerLeads", () => {
        it("should successfully push customer leads and update the stage to SUCCESS", async () => {
            const dialerData: IDialerData = dialerCustomerData as any;

            const mockLeads = [
                {
                    _id: "1",
                    itms_ticket_id: "123",
                    customer_list_id: "abc",
                    lob: "motor",
                    phone_number: "9000000000",
                    first_name: "John",
                },
            ];

            // Mock repository find method
            jest.spyOn(dialerCustomerRepository, "find").mockResolvedValue(mockLeads as any);

            // Mock formatDialerLeadData
            jest.spyOn(service, "formatDialerLeadData").mockResolvedValue(formatDialerData);

            // Mock addLeadToCloudDialer
            jest.spyOn(service, "addLeadToCloudDialer").mockResolvedValue([
                { success: true, data: { vicidial_list: { vendor_lead_code: "123", list_id: "abc" } } },
            ]);

            // Mock repository updateMany method
            const updateSpy = jest.spyOn(dialerCustomerRepository, "updateMany").mockResolvedValue(dialerData as any);

            // Execute the function
            const result = await service.pushCustomerLeads(reqQuery);

            // Verify the repository was called
            expect(dialerCustomerRepository.find).toHaveBeenCalledWith(expect.any(Object), expect.any(Object), {
                limit: 10,
                sortOptions: { _id: -1 },
            });

            // Verify the success case update
            expect(updateSpy).toHaveBeenCalledWith(
                { itms_ticket_id: "123", customer_list_id: "abc" },
                {
                    stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.SUCCESS,
                    status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.SUCCESS,
                },
            );

            // Verify response
            expect(result).toEqual({ status: 200, message: "Leads Details Updated Successfully" });
        });

        it("should update leads to FAILED status if lead push fails", async () => {
            const mockLeads = [
                {
                    _id: "1",
                    itms_ticket_id: 124,
                    customer_list_id: 1233,
                    lob: "health",
                    phone_number: "9111111111",
                    first_name: "Jane",
                },
            ];
            const dialerData: IDialerData = dialerCustomerData as any;
            jest.spyOn(dialerCustomerRepository, "find").mockResolvedValue(mockLeads as any);
            jest.spyOn(service, "formatDialerLeadData").mockResolvedValue(formatDialerData);

            // Simulate failure in lead push
            jest.spyOn(service, "addLeadToCloudDialer").mockResolvedValue([
                {
                    success: false,
                    message: "Vendor lead code already exists",
                    data: { vicidial_list: { vendor_lead_code: 124, list_id: 1233 } },
                },
            ]);

            const updateSpy = jest
                .spyOn(dialerCustomerRepository, "updateMany")
                .mockResolvedValue({ message: "Dialer data updated successfully" });

            const result = await service.pushCustomerLeads(reqQuery);

            expect(updateSpy).toHaveBeenCalledWith(
                { itms_ticket_id: 124, customer_list_id: 1233 },
                {
                    stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                    status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                    error: "Vendor lead code already exists",
                },
            );

            expect(result).toEqual({ status: 200, message: "Leads Details Updated Successfully" });
        });

        it("should handle errors during lead push and update lead status to FAILED", async () => {
            const mockLeads = [
                {
                    _id: "2",
                    itms_ticket_id: 1234,
                    customer_list_id: 1233,
                    lob: "motor",
                    phone_number: "9222222222",
                    first_name: "Tom",
                },
            ];

            // Mock repository and method calls
            jest.spyOn(dialerCustomerRepository, "find").mockResolvedValue(mockLeads as any);
            jest.spyOn(service, "formatDialerLeadData").mockResolvedValue(formatDialerData);

            // Simulate an error in addLeadToCloudDialer
            jest.spyOn(service, "addLeadToCloudDialer").mockRejectedValue(
                ResponseFormatter.getFormattedError("DS0012", MessageConstants.INTERNAL_ERROR),
            );

            // Spy on the updateMany method
            const updateSpy = jest
                .spyOn(dialerCustomerRepository, "updateMany")
                .mockResolvedValue({ message: "Dialer data updated successfully" });

            // Execute function and expect the formatted error with the stringified error object
            await expect(service.pushCustomerLeads(reqQuery)).rejects.toEqual(
                ResponseFormatter.getFormattedError(
                    "DS0012",
                    MessageConstants.INTERNAL_ERROR,
                    JSON.stringify(ResponseFormatter.getFormattedError("DS0012", MessageConstants.INTERNAL_ERROR)),
                ),
            );

            // Verify that the updateMany method was called with the correct arguments
            expect(updateSpy).toHaveBeenCalledWith(
                { itms_ticket_id: { $in: [1234] } },
                {
                    stage: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_CODE.FAILED,
                    error: JSON.stringify(
                        ResponseFormatter.getFormattedError("DS0012", MessageConstants.INTERNAL_ERROR),
                    ), // Ensure that the error message is properly formatted
                    status: Constants.AUTOMATE_DIALER_CONSTANT.DIALER_STATUS_NAME.FAILED,
                },
            );
        });
    });

    describe("notify", () => {
        it("should send email and update notification status successfully when there are no incomplete leads", async () => {
            const mockFileDetails = [
                {
                    _id: "123",
                    file_name: "testFile.xlsx",
                    customer_list_id: 1233,
                    dealer_list_id: 1234,
                    doc_id: "doc123",
                },
            ];
            const mockAccessId = "access123";
            const fileSchema: IDialerData = fileSchemaData as any;
            jest.spyOn(dialerFileRepository, "find").mockResolvedValue(mockFileDetails);
            jest.spyOn(dialerCustomerRepository, "countDocuments").mockResolvedValue(0); // No incomplete customer leads
            jest.spyOn(dialerDealerRepository, "countDocuments").mockResolvedValue(0); // No incomplete dealer leads
            jest.spyOn(service, "generateAccessId").mockResolvedValue(mockAccessId);
            jest.spyOn(service, "sendMail").mockResolvedValue(true);
            jest.spyOn(dialerFileRepository, "update").mockResolvedValue(fileSchema as any);

            const result = await service.notify({ limit: 20, doc_id: "212" });

            expect(result).toEqual({ message: "Mail Sent Successfully", status: 200 });
            expect(dialerFileRepository.update).toHaveBeenCalledWith("123", {
                is_notified: true,
                notified_date: expect.any(String),
            });
        });

        it("should handle error during email sending", async () => {
            const mockFileDetails = [
                {
                    _id: "123",
                    file_name: "testFile.xlsx",
                    customer_list_id: 1233,
                    dealer_list_id: 1234,
                    doc_id: "doc123",
                },
            ];
            const mockAccessId = "access123";

            jest.spyOn(dialerFileRepository, "find").mockResolvedValue(mockFileDetails);
            jest.spyOn(dialerCustomerRepository, "countDocuments").mockResolvedValue(0);
            jest.spyOn(dialerDealerRepository, "countDocuments").mockResolvedValue(0);
            jest.spyOn(service, "generateAccessId").mockResolvedValue(mockAccessId);
            jest.spyOn(service, "sendMail").mockRejectedValue(
                ResponseFormatter.getFormattedError("DS0013", "Failed to send mail"),
            );

            await expect(service.notify({ limit: 20, doc_id: "212" })).rejects.toEqual(
                ResponseFormatter.getFormattedError("DS0013", "Failed to send mail"),
            );
        });

        it("should skip sending email if incomplete leads exist", async () => {
            const mockFileDetails = [
                {
                    _id: "123",
                    file_name: "testFile.xlsx",
                    customer_list_id: 1233,
                    dealer_list_id: 1234,
                    doc_id: "doc123",
                },
            ];
            const dialerData: IDialerData = dialerCustomerData as any;

            // Mock repository and method calls
            jest.spyOn(dialerFileRepository, "find").mockResolvedValue(mockFileDetails);
            jest.spyOn(dialerCustomerRepository, "countDocuments").mockResolvedValue(2); // Incomplete customer leads
            jest.spyOn(dialerDealerRepository, "countDocuments").mockResolvedValue(0);

            // Mock sendMail and update to track their calls
            const sendMailSpy = jest.spyOn(service, "sendMail").mockResolvedValue(true);
            const updateSpy = jest.spyOn(dialerFileRepository, "update").mockResolvedValue(dialerData as any);

            const result = await service.notify({ limit: 20, doc_id: "212" });

            // Assertions
            expect(result).toEqual({ message: "Mail Sent Successfully", status: 200 });
            expect(sendMailSpy).not.toHaveBeenCalled(); // Ensure sendMail was not called
            expect(updateSpy).not.toHaveBeenCalled(); // Ensure update was not called
        });
    });
});
