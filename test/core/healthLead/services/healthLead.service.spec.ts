import { Test, TestingModule } from "@nestjs/testing";
import { HealthLeadService } from "../../../../src/core/healthLead/services/healthLead.service";
import { HealthLeadRepository } from "../../../../src/core/healthLead/repositories/healthLead.repository";
import { HealthLeadLMWService } from "../../../../src/core/healthLead/services/healthLeadLMW.service";
import { HealthLeadLMSService } from "../../../../src/core/healthLead/services/healthLeadLMS.service";
import { HealthFailedLeadRepository } from "../../../../src/core/healthLead/repositories/healthFailedLeads.repository";
import MasterService from "../../../../src/core/common/services/master.service";
import { EncryptionService } from "../../../../src/core/common/services/encryption.service";
import {
    IHealthLeadDoc,
    IHealthLMSResponse,
    IHealthLMWResponse,
    IMasterData,
} from "../../../../src/core/healthLead/interfaces/healthLead.interface";
import { Constants } from "../../../../src/config/constants/constants";
import {
    existingHealthLead,
    getInsurerMasterOccupationRelationsData,
    healthLeadMockData,
    healthLmwResponseData,
} from "../../../config/constants/healthMockData";

describe("HealthLeadService", () => {
    let service: HealthLeadService;
    let healthLeadRepository: HealthLeadRepository;
    let healthLeadLMWService: HealthLeadLMWService;
    let healthLeadLMSService: HealthLeadLMSService;
    let healthFailedLeadRepository: HealthFailedLeadRepository;
    let masterService: MasterService;
    let encryptionService: EncryptionService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                HealthLeadService,
                {
                    provide: HealthLeadRepository,
                    useValue: {
                        findOne: jest.fn(),
                        create: jest.fn(),
                        updateById: jest.fn(),
                    },
                },
                {
                    provide: HealthLeadLMWService,
                    useValue: {
                        createLMWLead: jest.fn(),
                    },
                },
                {
                    provide: HealthLeadLMSService,
                    useValue: {
                        pushRenewalLeadsToLMS: jest.fn(),
                    },
                },
                {
                    provide: HealthFailedLeadRepository,
                    useValue: {
                        create: jest.fn(),
                    },
                },
                {
                    provide: MasterService,
                    useValue: {
                        getInsurerMasterOccupationRelations: jest.fn(),
                    },
                },
                {
                    provide: EncryptionService,
                    useValue: {},
                },
            ],
        }).compile();

        service = module.get<HealthLeadService>(HealthLeadService);
        healthLeadRepository = module.get<HealthLeadRepository>(HealthLeadRepository);
        healthLeadLMWService = module.get<HealthLeadLMWService>(HealthLeadLMWService);
        healthLeadLMSService = module.get<HealthLeadLMSService>(HealthLeadLMSService);
        healthFailedLeadRepository = module.get<HealthFailedLeadRepository>(HealthFailedLeadRepository);
        masterService = module.get<MasterService>(MasterService);
        encryptionService = module.get<EncryptionService>(EncryptionService);
    });

    it("should be defined", () => {
        expect(service).toBeDefined();
    });

    describe("processConsumerData", () => {
        it("should handle when leadData is null", async () => {
            const result = await service.processConsumerData(null);
            expect(result.success).toBeFalsy();
            expect(result.reQueue).toBeFalsy();
        });

        it("should handle retry limit exceeded", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            leadData.retry = Constants.RABBITMQ.QUEUES.HEALTH_RENEWAL_LEAD.max_retry + 1;
            const result = await service.processConsumerData(leadData);
            expect(result.success).toBeFalsy();
            expect(result.reQueue).toBeFalsy();
        });

        it("should handle error and reQueue", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            jest.spyOn(service, "checkAndCreateLeadData").mockRejectedValue(new Error("Some error"));
            const result = await service.processConsumerData(leadData);
            expect(result.success).toBeFalsy();
            expect(result.reQueue).toBeFalsy();
        });

        it("should handle success", async () => {
            const insurerSlug = "maxbupa";
            const planId = 103;
            const masterTypes = "insurer";
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const expectedmasterApiResponse = getInsurerMasterOccupationRelationsData;
            leadData.retry = 1;
            jest.spyOn(service, "checkAndCreateLeadData").mockResolvedValue(leadData);
            jest.spyOn(masterService, "getInsurerMasterOccupationRelations").mockResolvedValue(
                expectedmasterApiResponse,
            );
            jest.spyOn(service, "processLeadAtLMW").mockResolvedValue(true);
            jest.spyOn(service, "processLeadAtLMS").mockResolvedValue(true);
            const result = await service.processConsumerData(leadData);
            expect(masterService.getInsurerMasterOccupationRelations).toHaveBeenCalledWith(
                insurerSlug,
                planId,
                masterTypes,
            );
            expect(result.success).toBeTruthy();
            expect(result.reQueue).toBeFalsy();
        });
    });

    describe("checkAndCreateLeadData", () => {
        it("should create new lead if no existing lead found", async () => {
            const query = { itms_ticket_id: healthLeadMockData.itms_ticket_id };
            const leadData: IHealthLeadDoc = healthLeadMockData as any;

            jest.spyOn(healthLeadRepository, "findOne").mockResolvedValue(null);
            jest.spyOn(healthLeadRepository, "create").mockResolvedValue(leadData as any); // here i have to provide return data of create function of healthLeadRepository

            const result = await service.checkAndCreateLeadData(leadData);

            expect(healthLeadRepository.findOne).toHaveBeenCalledWith(query);
            expect(healthLeadRepository.create).toHaveBeenCalledWith(leadData);
            expect(result).toEqual(leadData); // here i have to create data similar to leadData but will have some extra fields
        });

        it("should return existing lead if found", async () => {
            const query = { itms_ticket_id: healthLeadMockData.itms_ticket_id };
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const existingLeadData = existingHealthLead as any;
            jest.spyOn(healthLeadRepository, "findOne").mockResolvedValue(existingLeadData);
            const result = await service.checkAndCreateLeadData(leadData);
            expect(healthLeadRepository.findOne).toHaveBeenCalledWith(query);
            expect(healthLeadRepository.create).not.toHaveBeenCalled();
            expect(result).toEqual(existingLeadData); // here i have to create data similar to existingLeadData just need to add extra field i.e, "status"
        });

        it("should reject with error when lead data is empty", async () => {
            await expect(service.checkAndCreateLeadData(null)).rejects.toEqual({
                code: "HLS001",
                message: "Internal Error.",
                detail: "{}",
                displayMessage: "Internal Error.",
            });

            expect(healthLeadRepository.findOne).not.toHaveBeenCalled();
            expect(healthLeadRepository.create).not.toHaveBeenCalled();
        });

        it("should reject with formatted error when repository throws error", async () => {
            jest.spyOn(healthLeadRepository, "findOne").mockRejectedValue(new Error("Database error"));

            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            await expect(service.checkAndCreateLeadData(leadData)).rejects.toEqual({
                code: "HLS001",
                message: "Internal Error.",
                detail: "{}",
                displayMessage: "Internal Error.",
            });

            expect(healthLeadRepository.findOne).toHaveBeenCalledWith({
                itms_ticket_id: 2147495704,
            });
            expect(healthLeadRepository.create).not.toHaveBeenCalled();
        });
    });

    describe("prepareAndValidateLeadData", () => {
        it("should resolve successfully when validation passes", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;

            jest.spyOn(service as any, "piInfoValidation").mockResolvedValue(true);
            jest.spyOn(service, "updateAgeofMembers").mockResolvedValue(true);
            jest.spyOn(healthLeadRepository, "updateById").mockResolvedValue(leadData as any); // here i have to provide return data of updateById
            const result = await service.prepareAndValidateLeadData(leadData);
            expect(result).toBe(true);
        });

        it("should reject with HLS002 error when piInfoValidation validation fails", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;

            const validationError = { code: "HLS003", message: "Validation error" };
            jest.spyOn(service as any, "piInfoValidation").mockRejectedValue(validationError);
            await expect(service.prepareAndValidateLeadData(leadData)).rejects.toEqual({
                code: "HLS003",
                message: "Validation error",
            });
        });

        it("should reject with HLS002 error when update fails", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const validationError = { code: "HLR003", message: "Validation error" };

            jest.spyOn(service as any, "piInfoValidation").mockResolvedValue(true);
            jest.spyOn(service, "updateAgeofMembers").mockResolvedValue(true);
            jest.spyOn(healthLeadRepository, "updateById").mockRejectedValue(validationError);

            await expect(service.prepareAndValidateLeadData(leadData)).rejects.toEqual({
                code: "HLR003",
                message: "Validation error",
            });
        });
    });

    describe("processLeadForMaster", () => {
        it("should update lead stage and masterData when master service returns data", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const masterData: IMasterData = getInsurerMasterOccupationRelationsData;
            const insurerSlug = leadData.order.order_details[1].insurer_slug;
            const planId = Number(leadData.order.order_details[1].plan_id);

            jest.spyOn(masterService, "getInsurerMasterOccupationRelations").mockResolvedValue(masterData);
            const result = await service.processLeadForMaster(leadData);

            expect(masterService.getInsurerMasterOccupationRelations).toHaveBeenCalledWith(
                insurerSlug,
                planId,
                "insurer",
            );
            expect(healthLeadRepository.updateById).toHaveBeenCalledWith(leadData._id, {
                stage: leadData.stage,
                masterData: leadData.masterData,
            });
            expect(result).toEqual(masterData.data);
        });

        it("should reject with error message when master service does not return data", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const insurerSlug = leadData.order.order_details[1].insurer_slug;
            const planId = Number(leadData.order.order_details[1].plan_id);

            jest.spyOn(masterService, "getInsurerMasterOccupationRelations").mockResolvedValue(null);

            await expect(service.processLeadForMaster(leadData)).rejects.toEqual({
                code: "HLS005",
                detail: "null",
                displayMessage: "Invalid or Empty Master Data Response",
                message: "Invalid or Empty Master Data Response",
            });

            expect(masterService.getInsurerMasterOccupationRelations).toHaveBeenCalledWith(
                insurerSlug,
                planId,
                "insurer",
            );
            expect(healthLeadRepository.updateById).not.toHaveBeenCalled();
        });

        it("should reject with error message when planId or insurerSlug is missing", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            leadData.order.order_details[1].insurer_slug = "";
            const errorMessage = "Plan or insurer details are missing";

            await expect(service.processLeadForMaster(leadData)).rejects.toEqual({
                code: "HLS006",
                detail: '{"name":"InvalidInputException"}',
                displayMessage: "Internal Error.",
                message: "Internal Error.",
            });

            expect(masterService.getInsurerMasterOccupationRelations).not.toHaveBeenCalled();
            expect(healthLeadRepository.updateById).not.toHaveBeenCalled();
        });

        it("should reject with error message when master service throws an error", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const errorMessage = "Internal server error";

            jest.spyOn(masterService, "getInsurerMasterOccupationRelations").mockRejectedValue(new Error(errorMessage));

            await expect(service.processLeadForMaster(leadData)).rejects.toEqual({
                code: "HLS006",
                detail: '{"name":"InvalidInputException"}',
                displayMessage: "Internal Error.",
                message: "Internal Error.",
            });
        });
    });

    describe("processLeadAtLMW", () => {
        it("should update lead and resolve promise on success", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const lmwResponse: IHealthLMWResponse = healthLmwResponseData;

            jest.spyOn(healthLeadLMWService, "createLMWLead").mockResolvedValue(lmwResponse);

            const result = await service.processLeadAtLMW(leadData);

            expect(result).toEqual(true);
        });

        it("should reject promise with error message on failure", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const errorMessage = "LMW service error message";

            jest.spyOn(healthLeadLMWService, "createLMWLead").mockRejectedValue(new Error(errorMessage));

            await expect(service.processLeadAtLMW(leadData)).rejects.toEqual({
                code: "HLS007",
                detail: "{}",
                displayMessage: "Internal Error.",
                message: "Internal Error.",
            });
        });
    });

    describe("processLeadAtLMS", () => {
        it("should successfully process lead at LMS", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const lmsResponse: IHealthLMSResponse = {
                lead_id: Number(leadData.visit_id),
                status: "SUCCESSFULLY SENT TO LMS",
            };
            jest.spyOn(healthLeadLMSService, "pushRenewalLeadsToLMS").mockResolvedValue(lmsResponse);

            const result = await service.processLeadAtLMS(leadData);

            expect(result).toBe(true);

            expect(healthLeadRepository.updateById).toHaveBeenCalledWith(leadData._id, leadData);
        });

        it("should handle error from LMS service", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const errorMessage = "Error message from LMS service";
            jest.spyOn(healthLeadLMSService, "pushRenewalLeadsToLMS").mockRejectedValue(new Error(errorMessage));

            await expect(service.processLeadAtLMS(leadData)).rejects.toEqual({
                code: "HLS008",
                detail: "{}",
                displayMessage: "Internal Error.",
                message: "Internal Error.",
            });
        });
    });

    describe("updateLeadAndSaveError", () => {
        it("should update lead and create failed lead when an error occurs", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const error = new Error("Sample error");

            const result = await service.updateLeadAndSaveError(leadData, error);
            expect(result).toBe(true);
        });

        it("should handle error from updatebyid", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const error = new Error("Sample error");
            jest.spyOn(healthLeadRepository, "updateById").mockRejectedValue(new Error("Database error"));

            expect(await service.updateLeadAndSaveError(leadData, error)).toEqual(true);
        });
    });
});
