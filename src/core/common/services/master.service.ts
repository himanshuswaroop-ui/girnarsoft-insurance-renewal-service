import { ThirdPartyUtility } from "src/lib/thirdPartyUtility.lib";
import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { ThirdPartyGetDto, ThirdPartyPostDto } from "src/lib/dto/thirdParty.dto";
import { ILooseObject } from "src/helper/Utils";
import { ThirdPartyApiLogService } from "src/common/outboundLog/thirdPartyApilog.service";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";

@Injectable()
export default class MasterService {
    constructor(
        private thirdPartyUtility: ThirdPartyUtility,
        private thirdPartyApiLogService: ThirdPartyApiLogService,
    ) {}

    public async prepareMasterRequestBody(insurerSlug: string, planId: number, masterTypes: string) {
        try {
            const apiQueryObject: ILooseObject = {};
            apiQueryObject[`${insurerSlug}`] = planId;
            const data = {
                limit: -1,
                subProductTypeId: 4,
                isFormatData: 1,
                insurerPlan: `${JSON.stringify(apiQueryObject)}`,
                masterType: `${masterTypes}`,
            };
            return data;
        } catch (err) {
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MS001",
                    MessageConstants.MASTER_DATA_STAGE_FAILED,
                    JSON.stringify(err),
                ),
            );
        }
    }

    public async getInsurerMasterOccupationRelations(
        insurerSlug: string,
        planId: number,
        masterTypes: string,
        leadId: string,
    ) {
        try {
            const reqBody = await this.prepareMasterRequestBody(insurerSlug, planId, masterTypes);
            const thirdPartyRequest: ThirdPartyGetDto = {
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.SERVICE.MASTER_DATA.API_NAME,
                url: `${Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.BASE_URL}${Constants.THIRD_PARTY_SERVICE_URL.MASTER_SERVICE.SERVICE.MASTER_DATA.URL}`,
                body: reqBody,
                headers: { "Content-Type": "application/json" },
                options: {},
                leadId,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };

            const apiResponse: any = await this.thirdPartyUtility.get2(thirdPartyRequest);
            return apiResponse;
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MS002",
                    MessageConstants.MASTER_DATA_STAGE_FAILED,
                    JSON.stringify(e),
                ),
            );
        }
    }

    public async getMotorInsurerName(previousInsurerId: number | string, leadId: number | string) {
        try {
            const reqBody = {
                insurerId: previousInsurerId,
            };

            const thirdPartyRequest: ThirdPartyPostDto = {
                leadId: String(leadId),
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_MASTER_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.MOTOR_MASTER_SERVICE.SERVICE.INSURERS_MASTER.URL,
                body: reqBody,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.MOTOR_MASTER_SERVICE.SERVICE.INSURERS_MASTER.API_NAME,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };
            const insurerMasterResponse = await this.thirdPartyUtility.post2(thirdPartyRequest);
            const insurers = insurerMasterResponse?.data || [];
            const insurer = insurers.find(
                (insurerData: any) => String(insurerData?.insurerId) === String(previousInsurerId),
            );
            return insurer?.insurerName || "";
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MS005",
                    MessageConstants.MASTER_DATA_STAGE_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    public async getHealthInsurerName(insurerId: number | string, leadId: number | string) {
        try {
            const query: any = {
                limit: -1,
                subProductTypeId: 4,
                insurerId,
            };

            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId: String(leadId),
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_MASTER_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.HEALTH_MASTER_SERVICE.SERVICE.INSURER_MASTER.URL,
                body: query,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.HEALTH_MASTER_SERVICE.SERVICE.INSURER_MASTER.API_NAME,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };
            const insurerMasterResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            return insurerMasterResponse?.data?.[0]?.insurerName || "";
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MS006",
                    MessageConstants.MASTER_DATA_STAGE_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    /**
     * Pulls every insurer from the insurer master and returns insurerId -> claim settlement
     * ratio as a number. The api sends it as a string ("99.80"); insurers without a usable
     * value are left out so they do not skew the csr range with a 0.
     */
    public async getInsurerClaimSettlementRatios(productTypeId: number, leadId = ""): Promise<Record<string, number>> {
        try {
            const query: any = {
                limit: -1,
                productTypeId,
            };

            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId: String(leadId),
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.INSURER_MASTER_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.INSURER_MASTER_SERVICE.SERVICE.INSURER_MASTER.URL,
                body: query,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.INSURER_MASTER_SERVICE.SERVICE.INSURER_MASTER.API_NAME,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
                moduleName: Constants.MODULE_NAMES.ADVANCED_BOT_QUOTES,
            };

            const insurerMasterResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            const insurers: any[] = Array.isArray(insurerMasterResponse?.data) ? insurerMasterResponse.data : [];

            if (insurers.length === 0) {
                throw ResponseFormatter.getFormattedError(
                    "MS009",
                    MessageConstants.MASTER_DATA_STAGE_FAILED,
                    "Insurer master returned no data",
                );
            }

            const csrByInsurerId: Record<string, number> = {};
            for (const insurer of insurers) {
                const insurerId = insurer?.insurerId;
                const csr = parseFloat(
                    String(insurer?.claimSettlementRatio ?? "")
                        .replace("%", "")
                        .trim(),
                );
                if (insurerId !== undefined && insurerId !== null && Number.isFinite(csr) && csr > 0) {
                    csrByInsurerId[String(insurerId)] = csr;
                }
            }

            return csrByInsurerId;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MS010",
                    MessageConstants.MASTER_DATA_STAGE_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    public async getVariantCar(versionId: string, vehicleCategory: string, lead_id: string) {
        try {
            const query: any = {};
            query.versionId = versionId;
            switch (vehicleCategory) {
                case Constants.vehicleCategoryMapping.car:
                    query.fetchData = "all_variant";
                    break;
                case Constants.vehicleCategoryMapping.bike:
                    query.fetchData = "tw_mmv";
                    break;
                case Constants.vehicleCategoryMapping.pcv:
                case Constants.vehicleCategoryMapping.gcv:
                case Constants.vehicleCategoryMapping.misc:
                    query.fetchData = "cfw_mmv";
                    query.categoryId = vehicleCategory;
                    break;
                default:
                    return Promise.reject(ResponseFormatter.getFormattedError("MS007", "VEHICLE_CATEGORY_NOT_VALID"));
            }

            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId: lead_id,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.VERSION_DETAILS.URL,
                body: query,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.VERSION_DETAILS.API_NAME,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };
            const variantResponse = await this.thirdPartyUtility.get2(thirdPartyRequest);
            const finalResponse = variantResponse.data;
            return finalResponse;
        } catch (error) {
            if (error.code && error.message) {
                return Promise.reject(error);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MS003",
                    MessageConstants.MASTER_DATA_STAGE_FAILED,
                    JSON.stringify(error),
                ),
            );
        }
    }

    public async getVariant(
        versionId: string,
        vehicleCategory: string,
        vehicleSubCategory: string,
        cvInsurerId: number,
        lead_id: string,
    ) {
        try {
            const query: any = {};
            query.versionId = versionId;
            if (cvInsurerId) {
                query.insurer_id = cvInsurerId;
            }
            const defaultVariant = {
                version_id: versionId,
                make_id: "",
                model_id: 0,
                parent_model_id: 0,
                make: "",
                model: "",
                variant: "",
                cc: "",
                gvw: "",
                seats: "",
                fuel: "",
                parentVersionId: 0,
            };

            if (vehicleCategory === Constants.vehicleCategoryMapping.car) {
                query.fetchData = "all_variant";
            } else if (vehicleCategory === Constants.vehicleCategoryMapping.bike) {
                query.fetchData = "tw_mmv";
            } else if (
                vehicleCategory === Constants.vehicleCategoryMapping.pcv ||
                vehicleCategory === Constants.vehicleCategoryMapping.gcv ||
                vehicleCategory === Constants.vehicleCategoryMapping.misc
            ) {
                query.fetchData = "cfw_mmv";
                query.categoryId = vehicleCategory;
                if (!vehicleSubCategory) {
                    return Promise.resolve(defaultVariant);
                }
                query.subCategoryId = vehicleSubCategory;
            } else {
                return Promise.resolve(defaultVariant);
            }

            const thirdPartyRequest: ThirdPartyGetDto = {
                leadId: lead_id,
                url:
                    Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.BASE_URL +
                    Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.MASTER_DETAILS.URL,
                body: query,
                apiName: Constants.THIRD_PARTY_SERVICE_URL.BROKERAGE_SERVICE.SERVICE.MASTER_DETAILS.API_NAME,
                thirdPartyApiLogService: this.thirdPartyApiLogService,
            };
            const response = await this.thirdPartyUtility.get2(thirdPartyRequest);
            if (response.data && response.data.length > 0) {
                const mmv = response.data[0];
                const mmvResp = {
                    version_id: versionId,
                    make_id: mmv.make_id,
                    model_id: mmv.model_id,
                    parent_model_id: mmv.parent_id ? mmv.parent_id : 0,
                    make: mmv.make ? mmv.make : mmv.make_display_name,
                    model: mmv.model ? mmv.model : mmv.model_display_name,
                    variant: mmv.version,
                    cc: mmv.cc,
                    gvw: mmv.gross_vehicle_weight ? mmv.gross_vehicle_weight : "",
                    seats: mmv.seats,
                    fuel: mmv.fuel,
                    parentVersionId: 0,
                    childVersionIds: [],
                };
                return mmvResp;
            } else {
                throw ResponseFormatter.getFormattedError("MS008", "Error while fetching MMV details");
            }
        } catch (e) {
            if (e.code && e.message) {
                return Promise.reject(e);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError(
                    "MS004",
                    MessageConstants.MASTER_DATA_STAGE_FAILED,
                    JSON.stringify(e),
                ),
            );
        }
    }
}
