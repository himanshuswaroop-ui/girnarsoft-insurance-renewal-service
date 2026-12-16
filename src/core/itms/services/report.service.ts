import { Inject, Injectable } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import moment = require("moment-timezone");
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Logger } from "winston";
import { TblTicketInsuranceUcd } from "src/sql/entities/TblTicketInsuranceUcd";
import { Brackets, Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";
import { Constants } from "src/config/constants/constants";
import { TblTickets } from "src/sql/entities/TblTickets";
import { TblInsHealthSyncFlag } from "src/sql/entities/TblInsHealthSyncFlag";
import { TblDealerInfo } from "src/sql/entities/TblDealerInfo";
import { TblInsHealthVisits } from "src/sql/entities/TblInsHealthVisits";
import { TblVehicleDetailPreBooked } from "src/sql/entities/TblVehicleDetailPreBooked";
import { GetEligibleLeadsQueryDto } from "../dto/report.dto";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { IConfigData } from "../interfaces/report.interface";
import { TblTicketFlags } from "src/sql/entities/TblTicketFlags";
import { TblState } from "src/sql/entities/TblStatus";
import { TblInsOfflineProposalData } from "src/sql/entities/TblInsOfflineProposalData";
import { TblCardekhoModel } from "src/sql/entities/TblCardekhoModel";
import { TblCardekhoVersion } from "src/sql/entities/TblCardekhoVersion";
import { TblBikedekhoVersion } from "src/sql/entities/TblBikedekhoVersion";
import { TblInsOnlineQuoteRequest } from "src/sql/entities/TblInsOnlineQuoteRequest";
import { TblInsOfflineQuoteRequest } from "src/sql/entities/TblInsOfflineQuoteRequest";
import { TblPolicyDetails } from "src/sql/entities/TblPolicyDetails";
import { TblInsUcdReuploadDocuments } from "src/sql/entities/TblInsUcdReuploadDocuments";

@Injectable()
export class ReportService {
    constructor(
        private configRepository: ConfigRepository,
        @InjectRepository(TblTicketInsuranceUcd)
        private readonly tblTicketInsuranceUcdSlave: Repository<TblTicketInsuranceUcd>,
        @InjectRepository(TblTickets) private readonly tblTickets: Repository<TblTickets>,
        @InjectRepository(TblVehicleDetailPreBooked)
        private readonly tblVehicleDetailPreBooked: Repository<TblVehicleDetailPreBooked>,
        @InjectRepository(TblInsHealthSyncFlag) private readonly tblInsHealthSyncFlag: Repository<TblInsHealthSyncFlag>,
        @InjectRepository(TblDealerInfo) private readonly tblDealerInfo: Repository<TblDealerInfo>,
        @InjectRepository(TblInsHealthVisits) private readonly tblInsHealthVisit: Repository<TblInsHealthVisits>,
        @InjectRepository(TblState) private readonly tblStatus: Repository<TblState>,
        @InjectRepository(TblInsOfflineProposalData)
        private readonly tblInsOfflineProposalData: Repository<TblInsOfflineProposalData>,
        @InjectRepository(TblCardekhoModel) private readonly tblCardekhoModel: Repository<TblCardekhoModel>,
        @InjectRepository(TblCardekhoVersion) private readonly tblCardekhoVersion: Repository<TblCardekhoVersion>,
        @InjectRepository(TblBikedekhoVersion) private readonly tblBikedekhoVersion: Repository<TblBikedekhoVersion>,
        @InjectRepository(TblInsOnlineQuoteRequest)
        private readonly tblInsOnlineQuoteRequest: Repository<TblInsOnlineQuoteRequest>,
        @InjectRepository(TblInsOfflineQuoteRequest)
        private readonly tblInsOfflineQuoteRequest: Repository<TblInsOfflineQuoteRequest>,
        @InjectRepository(TblPolicyDetails) private readonly tblPolicyDetails: Repository<TblPolicyDetails>,
        @InjectRepository(TblInsUcdReuploadDocuments)
        private readonly tblInsUcdReuploadDocuments: Repository<TblInsUcdReuploadDocuments>,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async getLeadPushCount(requestQuery: GetEligibleLeadsQueryDto, params: string) {
        try {
            let leadDataResponse: any;

            const startDate = requestQuery?.startDate
                ? moment(requestQuery.startDate, "YYYY-MM-DD").format("YYYY-MM-DD HH:mm:ss")
                : moment().startOf("month").format("YYYY-MM-DD HH:mm:ss");

            const endDate = requestQuery?.endDate
                ? moment(requestQuery.endDate, "YYYY-MM-DD").endOf("day").format("YYYY-MM-DD HH:mm:ss")
                : moment().endOf("month").format("YYYY-MM-DD HH:mm:ss");

            if (params === Constants.PRODUCT_TYPE_MAPPING.health) {
                leadDataResponse = await this.getHealthLeadPushCounts(startDate, endDate);
            }
            if (params === Constants.PRODUCT_TYPE_MAPPING.motor) {
                leadDataResponse = await this.getMotorLeadPushCounts(startDate, endDate);
            }
            const response = {
                meta: {
                    statusMessage: "success",
                    statusCode: 200,
                    displayMessage: "success",
                },
                data: leadDataResponse,
            };
            return Promise.resolve(response);
        } catch (err) {
            this.logger.error("error", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IRS001", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getMotorLeadPushCounts(startDate: string, endDate: string) {
        try {
            const baseQuery = await this.getMotorRawLeadPushCountQuery(startDate, endDate);
            const conditions = {
                config_name: Constants.DB_CONFIG_KEYS.LMS_ALLOWED_DEALERS_MOTOR,
            };
            const [configData]: any = await this.configRepository.find(conditions);
            const leadCountPromises = Object.values(Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING).map((source) => {
                const queryBuilder = this.getMotorLeadPushQueryBySource(
                    source.toLocaleLowerCase(),
                    baseQuery.clone(),
                    configData,
                );

                return queryBuilder.getRawMany();
            });

            const [b2bLeadCount, b2cLeadCount, fusionLeadCount] = await Promise.all(leadCountPromises);
            return { fusionLeadCount, b2cLeadCount, b2bLeadCount };
        } catch (err) {
            this.logger.error("Error in getMotorLeadPushCounts", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IRS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getMotorRawLeadPushCountQuery(startDate: string, endDate: string) {
        try {
            const query = this.tblTicketInsuranceUcdSlave
                .createQueryBuilder("tr")
                .select(["tr.policy_type", "vehicle.vehicle_type", "tr.insurer_id", "COUNT(*) AS count"])
                .addSelect(
                    `CASE
                        WHEN tr.add_lead_to_lms = 1 OR ttf.is_od_lead_pushed_to_lmw = 1 THEN 'SUCCESS'
                    WHEN tr.add_lead_to_lms = 3 OR ttf.is_od_lead_pushed_to_lmw = 3 THEN 'FAILED'
                    ELSE 'PROGRESS'
                    END AS lms_status`,
                )
                .innerJoin(TblTickets, "u", "u.id = tr.ticketId")
                .innerJoin(TblVehicleDetailPreBooked, "vehicle", "vehicle.id = tr.preBookedVehicleId")
                .leftJoin(TblTicketFlags, "ttf", "ttf.policyId = tr.policyId")
                .where(
                    new Brackets((qb) => {
                        qb.where("tr.tpPolicyEndDate BETWEEN :start AND :end", {
                            start: startDate,
                            end: endDate,
                        }).orWhere("tr.odPolicyEndDate BETWEEN :start AND :end", { start: startDate, end: endDate });
                    }),
                )
                .andWhere("u.status = :status", { status: Constants.LEAD_PUSH_REPORT.MOTOR_BOOKED_STATUS })
                .andWhere("vehicle.vehicleType IN (:...vehicleTypes)", {
                    vehicleTypes: Object.keys(Constants.LEAD_PUSH_REPORT.VEHICLE_TYPE_MAPPING),
                })
                .groupBy("tr.policy_type")
                .addGroupBy("vehicle.vehicle_type")
                .addGroupBy("tr.insurer_id")
                .addGroupBy("lms_status");

            return query;
        } catch (err) {
            this.logger.error("Error in getMotorRawLeadPushCountQuery", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IRS003", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private getMotorLeadPushQueryBySource(source: string, query: any, configData: IConfigData) {
        try {
            const dealerIds = configData.config_value?.dealerIds;
            switch (source) {
                case Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.fusionLeadCount.toLowerCase():
                    return query.andWhere("LOWER(tr.policy_sub_source) = LOWER(:fusion_sub_source)", {
                        fusion_sub_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.fusionLeadCount,
                    });
                case Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2cLeadCount.toLowerCase():
                    return query
                        .andWhere("LOWER(tr.policy_sub_source) <> LOWER(:fusion_sub_source)", {
                            fusion_sub_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.fusionLeadCount,
                        })
                        .andWhere(
                            new Brackets((qb) => {
                                qb.where("LOWER(tr.policy_source) = LOWER(:policy_source)", {
                                    policy_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2cLeadCount,
                                }).orWhere("tr.dealer_id IN (:...dealerIds)", { dealerIds });
                            }),
                        );
                case Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2bLeadCount.toLowerCase():
                    return query
                        .andWhere("LOWER(tr.policy_sub_source) <> LOWER(:fusion_sub_source)", {
                            fusion_sub_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.fusionLeadCount,
                        })
                        .andWhere("LOWER(tr.policy_source) <> LOWER(:policy_source)", {
                            policy_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2cLeadCount,
                        })
                        .andWhere("tr.dealer_id NOT IN (:...dealerIds)", { dealerIds });
                default:
                    throw new Error(`Invalid source: ${source}`);
            }
        } catch (err) {
            this.logger.error("Error in getMotorLeadPushQueryBySource", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IRS004", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getHealthLeadPushCounts(startDate: string, endDate: string) {
        try {
            const baseQuery = await this.getHealthRawLeadPushQuery(startDate, endDate);
            const conditions = {
                config_name: Constants.DB_CONFIG_KEYS.HEALTH_RENEWAL_DIALER_ELIGIBLE_CONFIG,
            };
            const [configData]: any = await this.configRepository.find(conditions);
            const leadCountPromises = Object.values(Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING).map((source) =>
                this.getHealthLeadPushQueryBySource(source.toLowerCase(), baseQuery.clone(), configData).getRawMany(),
            );

            const [b2bLeadCount, b2cLeadCount, fusionLeadCount] = await Promise.all(leadCountPromises);
            return { fusionLeadCount, b2cLeadCount, b2bLeadCount };
        } catch (err) {
            this.logger.error("Error in getMotorLeadPushCounts", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IRS005", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private async getHealthRawLeadPushQuery(startDate: string, endDate: string) {
        try {
            const query = await this.tblInsHealthVisit.createQueryBuilder("hv");

            query.select([
                `hv.insurer_id`,
                `COUNT(*) AS eligibleLeadCount`,
                `SUM(CASE WHEN hsf.renewalLeadStatus IN (1, 5) THEN 1 ELSE 0 END) AS successLeadCount`,
                `SUM(CASE WHEN hsf.renewalLeadStatus IN (2, 3, 4) THEN 1 ELSE 0 END) AS failedLeadCount`,
                `SUM(CASE WHEN hsf.renewalLeadStatus IS NULL OR hsf.renewalLeadStatus NOT IN (1,2,3,4,5)  THEN 1 ELSE 0 END) AS progressLeadCount`,
            ]);

            query
                .innerJoin(TblTickets, "t", "t.id = hv.ticketId")
                .leftJoin(TblDealerInfo, "del", "del.dealerId = hv.dealerId")
                .leftJoin(TblInsHealthSyncFlag, "hsf", "hsf.ticketId = hv.ticketId")
                .where("hv.policyEndDate BETWEEN :start AND :end", { start: startDate, end: endDate })
                .andWhere("t.status = :status", { status: Constants.ITMS_CASE_BOOKED_STATUS })
                .andWhere("hv.isLatest = :isLatest", { isLatest: 1 })
                .andWhere("hv.visitId != hv.ticketId")
                .andWhere("hv.businessType != :businessType", {
                    businessType: Constants.LEAD_PUSH_REPORT.HEALTH_BUSINESS_TYPE.GROUP,
                })
                .andWhere("hv.planType != :planType", {
                    planType: Constants.LEAD_PUSH_REPORT.HEALTH_PLAN_TYPE.CORONA_KAWACH,
                })
                .andWhere("hv.planId IS NOT NULL")
                .andWhere("hv.planId != :planId", { planId: 0 })
                .groupBy("hv.insurer_id");

            return Promise.resolve(query);
        } catch (err) {
            this.logger.error("Error in getHealthLeadPushCounts", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IRS006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    private getHealthLeadPushQueryBySource(source: string, query: any, configData: IConfigData) {
        try {
            const dealerIds = configData.config_value?.eligibleDealerIds;
            const dealerNames = configData.config_value?.eligibleDealerName?.filter((val: string) => val != null);
            switch (source) {
                case Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.fusionLeadCount.toLowerCase():
                    return query.andWhere("LOWER(hv.sub_source) = LOWER(:fusion_sub_source)", {
                        fusion_sub_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.fusionLeadCount,
                    });
                case Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2cLeadCount.toLowerCase():
                    return query
                        .andWhere("LOWER(hv.sub_source) <> LOWER(:fusion_sub_source)", {
                            fusion_sub_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.fusionLeadCount,
                        })
                        .andWhere(
                            new Brackets((qb) => {
                                qb.where("LOWER(hv.source) = LOWER(:policy_source)", {
                                    policy_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2cLeadCount,
                                })
                                    .orWhere("hv.dealer_id IN (:...dealerIds)", { dealerIds })
                                    .orWhere("del.dealer_org IN (:...dealerNames)", { dealerNames })
                                    .orWhere("del.dealer_org IS NULL");
                            }),
                        );
                case Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2bLeadCount.toLowerCase():
                    return query
                        .andWhere("LOWER(hv.sub_source) <> LOWER(:fusion_sub_source)", {
                            fusion_sub_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.fusionLeadCount,
                        })
                        .andWhere("LOWER(hv.source) <> LOWER(:policy_source)", {
                            policy_source: Constants.LEAD_PUSH_REPORT.SOURCE_MAPPING.b2cLeadCount,
                        })
                        .andWhere("hv.dealer_id NOT IN (:...dealerIds)", { dealerIds })
                        .andWhere("del.dealer_org NOT IN (:...dealerNames)", { dealerNames })
                        .andWhere("del.dealer_org IS NOT NULL");
                default:
                    throw new Error(`Invalid source: ${source}`);
            }
        } catch (err) {
            this.logger.error("Error in getMotorLeadPushQueryBySource", err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("IRS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    async getItmsDetails(policyId: number, selectQuery: string[]) {
        try {
            const result = await this.tblTicketInsuranceUcdSlave
                .createQueryBuilder("tr")
                .select(selectQuery)
                .leftJoin("tbl_tickets", "u", "u.id = tr.ticket_id")
                .leftJoin("tbl_vehicle_detail_pre_booked", "vehicle", "vehicle.id = tr.pre_booked_vehicle_id")
                .leftJoin("tbl_cardekho_model", "carModel", "vehicle.model_id = carModel.model_id")
                .leftJoin("tbl_cardekho_version", "carVersion", "carVersion.version_id = vehicle.variant_id")
                .leftJoin("tbl_bikedekho_version", "bdv", "bdv.variant_id = vehicle.variant_id")
                .leftJoin("tbl_ins_online_quote_request", "onl", "onl.ticket_id = tr.ticket_id")
                .leftJoin("tbl_ins_offline_quote_request", "off", "off.ticket_id = tr.policy_id")
                .leftJoin("tbl_ins_offline_proposal_data", "IOPD", "IOPD.ticket_id = u.id")
                .leftJoin("tbl_policy_details", "tpd", "tpd.ticket_id = u.id")
                .leftJoin("tbl_state", "S", "S.id = IOPD.state")
                .leftJoin("tbl_state", "state", "state.id = tr.car_central_state_id")
                .leftJoin("tbl_dealer_info", "del", "del.dealer_id = tr.dealer_id")
                .where("tr.policy_id = :policyId", { policyId })
                .getRawMany();

            return result?.[0];
        } catch (err) {
            this.logger.error("Error in getItmsDetails", err);
            return Promise.resolve({ error: JSON.stringify(err) });
        }
    }
}
