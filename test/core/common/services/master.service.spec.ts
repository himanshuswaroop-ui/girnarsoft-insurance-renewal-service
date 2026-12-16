import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import MasterService from "../../../../src/core/common/services/master.service";
import { Constants } from "src/config/constants/constants";
import { getInsurerMasterOccupationRelationsData } from "../../../config/constants/healthMockData";

describe("MasterService", () => {
    let masterService: MasterService;
    let thirdPartyUtilityMock: jest.Mocked<ThirdPartyUtility>;
    let thirdPartyApiLogServiceMock: jest.Mocked<ThirdPartyApiLogService>;

    beforeEach(() => {
        thirdPartyUtilityMock = {
            get2: jest.fn(),
        } as unknown as jest.Mocked<ThirdPartyUtility>;

        thirdPartyApiLogServiceMock = {
            // Mock any methods or properties needed
        } as unknown as jest.Mocked<ThirdPartyApiLogService>;

        masterService = new MasterService(thirdPartyUtilityMock, thirdPartyApiLogServiceMock);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it("should be defined", () => {
        expect(masterService).toBeDefined();
    });

    describe("prepareMasterRequestBody", () => {
        it("should prepare the master request body correctly", async () => {
            const insurerSlug = "maxbupa";
            const planId = 103;
            const masterTypes = "insurer";

            const expectedRequestBody = {
                limit: -1,
                subProductTypeId: 4,
                isFormatData: 1,
                insurerPlan: JSON.stringify({ [insurerSlug]: planId }),
                masterType: masterTypes,
            };

            const requestBody = await masterService.prepareMasterRequestBody(insurerSlug, planId, masterTypes);

            expect(requestBody).toEqual(expectedRequestBody);
        });

        it("should handle empty insurer slug correctly", async () => {
            const insurerSlug = "";
            const planId = 123;
            const masterTypes = "types";

            const expectedRequestBody = {
                limit: -1,
                subProductTypeId: 4,
                isFormatData: 1,
                insurerPlan: JSON.stringify({ [insurerSlug]: planId }),
                masterType: masterTypes,
            };

            const requestBody = await masterService.prepareMasterRequestBody(insurerSlug, planId, masterTypes);

            expect(requestBody).toEqual(expectedRequestBody);
        });
    });

    describe("getInsurerMasterOccupationRelations", () => {
        it("should fetch insurer master occupation relations", async () => {
            const insurerSlug = "maxbupa";
            const planId = 103;
            const masterTypes = "insurer";
            const expectedApiResponse = getInsurerMasterOccupationRelationsData;

            thirdPartyUtilityMock.get2.mockResolvedValue(expectedApiResponse);

            const apiResponse = await masterService.getInsurerMasterOccupationRelations(
                insurerSlug,
                planId,
                masterTypes,
            );

            expect(apiResponse).toEqual(expectedApiResponse);

            const expectedRequestBody = {
                limit: -1,
                subProductTypeId: 4,
                isFormatData: 1,
                insurerPlan: JSON.stringify({ [insurerSlug]: planId }),
                masterType: masterTypes,
            };

            expect(thirdPartyUtilityMock.get2).toHaveBeenCalledWith({
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.SERVICE.MASTER_DATA.API_NAME,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.SERVICE.MASTER_DATA.URL,
                body: expectedRequestBody,
                headers: { "Content-Type": "application/json" },
                options: {},
                thirdPartyApiLogService: thirdPartyApiLogServiceMock,
            });
        });

        it("should handle errors when fetching insurer master occupation relations", async () => {
            const insurerSlug = "insurer";
            const planId = 123;
            const masterTypes = "types";
            const errorMessage = "Error from Master Data API";

            thirdPartyUtilityMock.get2.mockRejectedValue(new Error(errorMessage));

            await expect(
                masterService.getInsurerMasterOccupationRelations(insurerSlug, planId, masterTypes),
            ).rejects.toThrowError(errorMessage);
        });
    });
});
