import { Test, TestingModule } from "@nestjs/testing";
import { HealthLeadRepository } from "../../../../src/core/healthLead/repositories/healthLead.repository";
import { getModelToken } from "@nestjs/mongoose";
import { HealthLead } from "../../../../src/core/healthLead/schema/healthLead.schema";
import { healthLeadMockData } from "../../../config/constants/healthMockData";
import { Model } from "mongoose";
import { IHealthLeadDoc } from "../../../../src/core/healthLead/interfaces/healthLead.interface";

describe("HealthLeadRepository", () => {
    let healthLeadRepository: HealthLeadRepository;
    let model: Model<HealthLead>;
    const mockLead = healthLeadMockData;

    const mockLeadRepository = {
        find: jest.fn(),
        findOne: jest.fn(),
        create: jest.fn(),
        findById: jest.fn(),
        findOneAndUpdate: jest.fn(),
        findByIdAndUpdate: jest.fn(),
        findByIdAndDelete: jest.fn(),
        updateMany: jest.fn(),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                HealthLeadRepository,
                {
                    provide: getModelToken(HealthLead.name),
                    useValue: mockLeadRepository,
                },
            ],
        }).compile();

        healthLeadRepository = module.get<HealthLeadRepository>(HealthLeadRepository);
        model = module.get<Model<HealthLead>>(getModelToken(HealthLead.name));
    });

    it("should be defined", () => {
        expect(healthLeadRepository).toBeDefined();
    });

    describe("findOne", () => {
        it("should return a health lead", async () => {
            const query = { itms_ticket_id: mockLead.itms_ticket_id };

            jest.spyOn(model, "findOne").mockReturnValue({
                exec: jest.fn().mockResolvedValue(mockLead),
            } as any);

            const result = await healthLeadRepository.findOne(query);

            expect(model.findOne).toHaveBeenCalledWith(query);
            expect(result).toEqual(mockLead);
        });

        it("should return null if lead not found", async () => {
            const query = { itms_ticket_id: 12345 };
            jest.spyOn(model, "findOne").mockReturnValue({
                exec: jest.fn().mockResolvedValue(null),
            } as any);
            const result = await healthLeadRepository.findOne(query);

            expect(model.findOne).toHaveBeenCalledWith(query);
            expect(result).toEqual(null);
        });
    });

    describe("create", () => {
        it("should create a new health lead", async () => {
            const healthLeadData: IHealthLeadDoc = healthLeadMockData as any;
            const expectedLead: IHealthLeadDoc = {
                _id: "661e19988e82ab2040e7e285",
                ...healthLeadData,
            } as any;

            jest.spyOn(model, "create").mockResolvedValue(expectedLead as never);

            const createdLead = await healthLeadRepository.create(healthLeadData);
            expect(model.create).toHaveBeenCalledWith(healthLeadData);
            expect(createdLead).toEqual(expectedLead);
        });

        it("should handle errors during lead creation", async () => {
            const healthLeadData: IHealthLeadDoc = healthLeadMockData as any;
            const errorMessage = "Database connection error";

            jest.spyOn(model, "create").mockRejectedValue(new Error(errorMessage) as never);

            await expect(healthLeadRepository.create(healthLeadData)).rejects.toEqual({
                code: "HLR002",
                detail: "{}",
                displayMessage: "Internal Error.",
                message: "Internal Error.",
            });
        });
    });

    describe("updateById", () => {
        it("should update the lead successfully", async () => {
            const healthLeadData: IHealthLeadDoc = healthLeadMockData as any;
            const leadId = "123aefg456";
            const updateValue = { stage: 1 };

            jest.spyOn(model, "findByIdAndUpdate").mockResolvedValue(healthLeadData as any);

            const updatedLead = await healthLeadRepository.updateById(leadId, updateValue);

            expect(updatedLead).toEqual(healthLeadData);
        });

        it("should handle errors during lead update", async () => {
            const healthLeadData: IHealthLeadDoc = healthLeadMockData as any;
            const leadId = "123aefg456";
            const updateValue = { stage: 1 };
            const errorMessage = "Database connection error";

            jest.spyOn(model, "findByIdAndUpdate").mockRejectedValue(errorMessage);

            await expect(healthLeadRepository.updateById(leadId, updateValue)).rejects.toEqual(
                "Database connection error",
            );
        });

        it("should handle lead not found during update", async () => {
            const leadId = "123aefg456";
            const updateValue = { stage: 1 };

            jest.spyOn(model, "findByIdAndUpdate").mockResolvedValue(null);

            const updatedLead = await healthLeadRepository.updateById(leadId, updateValue);

            expect(updatedLead).toBeNull();
        });
    });
});
