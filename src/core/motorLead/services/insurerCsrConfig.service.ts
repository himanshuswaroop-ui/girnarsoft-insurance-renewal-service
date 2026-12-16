import { Inject, Injectable } from "@nestjs/common";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { Constants } from "src/config/constants/constants";
import { ValidationUtility } from "src/lib/validationUtility.lib";
import MasterService from "src/core/common/services/master.service";
import { ConfigRepository } from "src/core/common/repositories/config.repository";
import { IInsurerScoreConfigEntry } from "../interfaces/motorAdvancedBotQuotes.interface";

/**
 * Per insurer claim settlement ratio for csr_score, stored in the config collection under
 * ADVANCED_BOT_QUOTES_INSURER_SCORE_DATA as `{ "<insurerId>": { csr: 98.5 } }`.
 *
 * Read through on every quotes hit: serve the doc if it exists and was written within
 * CSR_REFRESH_AFTER_MS, otherwise refetch the insurer master and write it back. There is no
 * manual sync step - a missing or stale doc heals itself on the next request.
 *
 * Cashless garage counts deliberately do not live here: they vary per rto, so they are fetched
 * per request and cached in redis instead.
 */
@Injectable()
export class InsurerCsrConfigService {
    private readonly config = Constants.ADVANCED_BOT_QUOTES;

    constructor(
        private readonly masterService: MasterService,
        private readonly configRepository: ConfigRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    /**
     * @returns insurerId -> csr. Empty only when the doc is absent AND the master api fails,
     *          which leaves every quote on CSR_UNKNOWN_SCORE rather than failing the api.
     */
    async getInsurerCsrMap(): Promise<Record<string, number>> {
        const storedDoc = await this.getStoredDoc();
        const storedCsrMap = this.flatten(storedDoc?.config_value);

        if (!this.needsRefresh(storedDoc)) {
            return storedCsrMap;
        }

        try {
            const fetchedCsrMap = await this.masterService.getInsurerClaimSettlementRatios(
                this.config.INSURER_MASTER_PRODUCT_TYPE_ID,
            );

            // Union of both sides: the fetch refreshes what it returns, and insurers the master
            // api no longer lists keep the csr already stored rather than losing it.
            const mergedCsrMap: Record<string, number> = { ...storedCsrMap, ...fetchedCsrMap };
            await this.persist(mergedCsrMap);

            this.logger.info("InsurerCsrConfigService ~ getInsurerCsrMap ~ refreshed:", {
                fetched: Object.keys(fetchedCsrMap).length,
                stored: Object.keys(mergedCsrMap).length,
                reason: storedDoc ? "stale" : "absent",
            });
            return mergedCsrMap;
        } catch (err) {
            // Serving a stale csr beats serving none: the alternative pushes every insurer onto
            // CSR_UNKNOWN_SCORE and drops csr out of the ranking entirely.
            this.logger.error("InsurerCsrConfigService ~ getInsurerCsrMap ~ refresh failed:", {
                err,
                servingStored: Object.keys(storedCsrMap).length,
            });
            return storedCsrMap;
        }
    }

    /** Absent doc, empty doc, or one last written more than CSR_REFRESH_AFTER_MS ago. */
    private needsRefresh(storedDoc: any): boolean {
        if (ValidationUtility.isEmpty(storedDoc?.config_value)) {
            return true;
        }
        const writtenAt = new Date(storedDoc?.updatedAt ?? storedDoc?.createdAt ?? 0).getTime();
        if (!Number.isFinite(writtenAt) || writtenAt <= 0) {
            return true;
        }
        return Date.now() - writtenAt >= this.config.CSR_REFRESH_AFTER_MS;
    }

    private async getStoredDoc(): Promise<any> {
        try {
            const [configDoc]: any = await this.configRepository.find({
                config_name: this.config.INSURER_SCORE_CONFIG_NAME,
            });
            return configDoc ?? null;
        } catch (err) {
            // Treated as absent so the master api still gets a chance to serve this request.
            this.logger.error("InsurerCsrConfigService ~ getStoredDoc ~ err:", err);
            return null;
        }
    }

    private async persist(csrMap: Record<string, number>): Promise<void> {
        try {
            const configValue: Record<string, IInsurerScoreConfigEntry> = {};
            for (const [insurerId, csr] of Object.entries(csrMap)) {
                configValue[insurerId] = { csr };
            }
            await this.configRepository.upsertByName(this.config.INSURER_SCORE_CONFIG_NAME, configValue);
        } catch (err) {
            // The values were already fetched, so the caller can score with them regardless. The
            // only cost of a failed write is refetching on the next hit.
            this.logger.error("InsurerCsrConfigService ~ persist ~ err:", err);
        }
    }

    /** `{ "2": { csr: 98 } }` -> `{ "2": 98 }`, dropping anything non numeric or non positive. */
    private flatten(configValue: any): Record<string, number> {
        if (ValidationUtility.isEmpty(configValue) || typeof configValue !== "object") {
            return {};
        }

        const csrMap: Record<string, number> = {};
        for (const [insurerId, entry] of Object.entries(configValue)) {
            const csr = Number((entry as any)?.csr);
            if (Number.isFinite(csr) && csr > 0) {
                csrMap[String(insurerId)] = csr;
            }
        }
        return csrMap;
    }
}
