import { HealthLeadLMSService } from "../../../../src/core/healthLead/services/healthLeadLMS.service";
import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { EncryptionService } from "src/core/common/services/encryption.service";
import { IHealthLeadDoc } from "../../../../src/core/healthLead/interfaces/healthLead.interface";
import {
    healthCrmMockData,
    healthLeadMockData,
    healthLmsCreateLeadData,
} from "../../../config/constants/healthMockData";

describe("HealthLeadLMSService", () => {
    let healthLeadLMSService: HealthLeadLMSService;
    let thirdPartyUtility: ThirdPartyUtility;
    let thirdPartyApiLogService: ThirdPartyApiLogService;
    let encryptionService: EncryptionService;

    beforeEach(() => {
        thirdPartyUtility = {
            get2: jest.fn(),
            post2: jest.fn(),
        } as unknown as jest.Mocked<ThirdPartyUtility>;

        thirdPartyApiLogService = {
            // Mock any methods or properties needed
        } as unknown as jest.Mocked<ThirdPartyApiLogService>;

        encryptionService = {
            // Mock any methods or properties needed
        } as unknown as jest.Mocked<EncryptionService>;

        healthLeadLMSService = new HealthLeadLMSService(thirdPartyUtility, thirdPartyApiLogService, encryptionService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it("should be defined", () => {
        expect(healthLeadLMSService).toBeDefined();
    });

    describe("pushRenewalLeadsToLMS", () => {
        it("should push renewal leads to LMS successfully", async () => {
            const data: IHealthLeadDoc = healthLeadMockData as any;

            jest.spyOn(healthLeadLMSService, "createCrmData").mockResolvedValue(healthCrmMockData as any);
            jest.spyOn(healthLeadLMSService as any, "crmValidations").mockImplementation((data: any) => {
                return Promise.resolve({ status: true });
            });
            jest.spyOn(healthLeadLMSService, "sendRenewalLeadToCrm").mockResolvedValue({
                lead_id: 123,
                status: "success",
            });
            jest.spyOn(healthLeadLMSService, "updateLMSIdInLMW").mockResolvedValue(true);

            await healthLeadLMSService.pushRenewalLeadsToLMS(data);
            const result = await healthLeadLMSService.pushRenewalLeadsToLMS(data);

            // expect(healthLeadLMSService.createCrmData).toHaveBeenCalledWith(data);
            // expect(healthLeadLMSService["crmValidations"]).toHaveBeenCalledWith(
            //   healthCrmMockData
            // );
            // expect(healthLeadLMSService.sendRenewalLeadToCrm).toHaveBeenCalledWith(
            //   data.visit_id,
            //   healthCrmMockData
            // );
            // expect(healthLeadLMSService.updateLMSIdInLMW).toHaveBeenCalledWith(
            //   data.lmw_mongo_id,
            //   String(healthLmsCreateLeadData.result.lead_id)
            // );
            expect(result).toEqual({ lead_id: 123, status: "success" });
        });

        it("should handle case where data does not meet criteria for pushing to CRM", async () => {
            const data: IHealthLeadDoc = healthLeadMockData as any;

            jest.spyOn(healthLeadLMSService, "createCrmData").mockResolvedValue(healthCrmMockData as any);
            jest.spyOn(healthLeadLMSService as any, "crmValidations").mockImplementation(() => {
                return Promise.reject(new Error("Validation failed"));
            });

            await expect(healthLeadLMSService.pushRenewalLeadsToLMS(data)).rejects.toEqual({
                code: "HLMSS002",
                message: "Internal Error.",
                detail: "{}",
                displayMessage: "Internal Error.",
            });

            // expect(healthLeadLMSService.createCrmData).toHaveBeenCalledWith(data);
            // expect(healthLeadLMSService["crmValidations"]).toHaveBeenCalledWith(
            //   healthCrmMockData
            // );
            // expect(healthLeadLMSService.pushRenewalLeadsToLMS).toHaveBeenCalled();
            // expect(healthLeadLMSService.sendRenewalLeadToCrm).not.toHaveBeenCalled();
            // expect(healthLeadLMSService.updateLMSIdInLMW).not.toHaveBeenCalled();
        });

        it("should handle error during process", async () => {
            const data: IHealthLeadDoc = healthLeadMockData as any;

            jest.spyOn(healthLeadLMSService, "createCrmData").mockRejectedValue(new Error("Error creating CRM data"));

            await expect(healthLeadLMSService.pushRenewalLeadsToLMS(data)).rejects.toEqual({
                code: "HLMSS002",
                message: "Internal Error.",
                detail: "{}",
                displayMessage: "Internal Error.",
            });

            // expect(healthLeadLMSService.createCrmData).toHaveBeenCalledWith(data);
            // expect(healthLeadLMSService.sendRenewalLeadToCrm).not.toHaveBeenCalled();
            // expect(healthLeadLMSService.updateLMSIdInLMW).not.toHaveBeenCalled();
        });
    });

    describe("sendRenewalLeadToCrm", () => {
        it("should send renewal lead to CRM successfully", async () => {
            const leadId = "123";
            const crmPushData: any = healthCrmMockData;

            jest.spyOn(thirdPartyUtility, "post2").mockResolvedValue(healthLmsCreateLeadData);
            const result = await healthLeadLMSService.sendRenewalLeadToCrm(leadId, crmPushData);

            expect(thirdPartyUtility.post2).toHaveBeenCalled();
            expect(result).toEqual({ lead_id: 9222599, status: "SUCCESSFULLY SENT TO LMS" });
        });

        it("should handle error during sending lead to CRM", async () => {
            const leadId = "123";
            const crmPushData: any = healthCrmMockData;

            jest.spyOn(thirdPartyUtility, "post2").mockRejectedValue(new Error("Error sending lead to CRM"));
            await expect(healthLeadLMSService.sendRenewalLeadToCrm(leadId, crmPushData)).rejects.toEqual({
                code: "HLMSS003",
                message: "Internal Error.",
                detail: "{}",
                displayMessage: "Internal Error.",
            });
        });
    });

    describe("updateLMSIdInLMW", () => {
        it("should update LMS ID in LMW successfully", async () => {
            const visitId = "63ea2d84849f0c7ab17fcc78";
            const leadId = "9222599";

            jest.spyOn(thirdPartyUtility, "post2").mockResolvedValue(healthLmsCreateLeadData);

            const result = await healthLeadLMSService.updateLMSIdInLMW(visitId, leadId);

            expect(thirdPartyUtility.post2).toHaveBeenCalled();
            expect(result).toBe(true);
        });

        it("should handle error during updating LMS ID in LMW", async () => {
            const visitId = "63ea2d84849f0c7ab17fcc78";
            const leadId = "9222599";

            jest.spyOn(thirdPartyUtility, "post2").mockRejectedValue(new Error("Error updating LMS ID in LMW"));

            await expect(healthLeadLMSService.updateLMSIdInLMW(visitId, leadId)).rejects.toThrowError(
                "Error updating LMS ID in LMW",
            );
            expect(thirdPartyUtility.post2).toHaveBeenCalled();
        });
    });

    describe("createCrmData", () => {
        it("should create CRM data successfully when member details are provided", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;
            const gender_primary = "Male";
            const spouse = "Yes";
            const self_relation = "Self";
            const spouse_gender = "Female";
            const spouse_age = 0;
            const memberRelationArray = [
                { age: 10, gender: "Male" },
                { age: 8, gender: "Female" },
            ];

            jest.spyOn(healthLeadLMSService as any, "prepareMemberDetails").mockImplementation(() => {
                return Promise.resolve({
                    gender_primary,
                    spouse,
                    self_relation,
                    spouse_gender,
                    spouse_age,
                    memberRelationArray,
                });
            });
            jest.spyOn(healthLeadLMSService as any, "getDecryptedData").mockImplementation((data: any) => {
                return Promise.resolve(true);
            });

            const result = await healthLeadLMSService.createCrmData(leadData);
            expect(result).toEqual(healthCrmMockData);
        });

        it("should create CRM data successfully when member details are not provided", async () => {
            const leadData: IHealthLeadDoc = healthLeadMockData as any;

            jest.spyOn(healthLeadLMSService as any, "prepareMemberDetails").mockImplementation(() => {
                return Promise.resolve([]);
            });
            jest.spyOn(healthLeadLMSService as any, "getDecryptedData").mockImplementation(() => {
                return Promise.resolve(true);
            });

            const result = await healthLeadLMSService.createCrmData(leadData);

            expect(result).toBeDefined();
        });
    });
});
