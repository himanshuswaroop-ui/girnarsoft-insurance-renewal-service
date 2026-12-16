import { Injectable, Inject } from "@nestjs/common";
import { ResponseFormatter } from "src/lib/responseFormatter.lib";
import { MessageConstants } from "src/config/constants/message.constants";
import { Logger } from "winston";
import { WINSTON_MODULE_PROVIDER } from "nest-winston";
import { IAuthenticatedUser } from "src/core/users/interfaces/IUsers";
import { HealthPlanFeaturesRepository } from "../repositories/healthPlanFeatures.repository";
import { IHealthPlanFeaturesData, ICsvValidationResult } from "../interfaces/healthPlanFeatures.interface";
import { HealthPlanFeaturesResponseDto } from "../dto/healthPlanFeatures.dto";
import csvParser from "csv-parser";
import { Readable } from "stream";

@Injectable()
export class HealthPlanFeaturesService {
    private readonly requiredColumns = [
        "plan_id",
        "ncb_value",
        "feature_list_1",
        "feature_list_2",
        "feature_list_3",
        "si_upper_cap",
        "si_calculation",
    ];
    private readonly maxFileSize = 1024 * 1024; // 1MB
    private readonly maxRows = 10000;
    private readonly batchSize = 250;

    constructor(
        private readonly healthPlanFeaturesRepository: HealthPlanFeaturesRepository,
        @Inject(WINSTON_MODULE_PROVIDER) private readonly logger: Logger,
    ) {}

    async uploadHealthPlanFeatures(
        file: Express.Multer.File,
        user: IAuthenticatedUser,
    ): Promise<HealthPlanFeaturesResponseDto> {
        try {
            // Validate file
            if (!file) {
                throw ResponseFormatter.getFormattedError("HPF001", MessageConstants.FILE_NOT_FOUND);
            }

            if (!user || !user.user) {
                throw ResponseFormatter.getFormattedError("HPF002", MessageConstants.AUTHENTICATION_FAILED);
            }

            // Validate file size
            if (file.size > this.maxFileSize) {
                throw ResponseFormatter.getFormattedError("HPF003", MessageConstants.FILE_SIZE_EXCEEDED);
            }

            // Validate file extension
            if (!file.originalname.toLowerCase().endsWith(".csv")) {
                throw ResponseFormatter.getFormattedError("HPF004", MessageConstants.INCORRECT_FILE_FORMAT);
            }

            // Parse and validate CSV
            const validationResult = await this.parseAndValidateCsv(file);

            if (!validationResult.isValid) {
                throw ResponseFormatter.getFormattedError(
                    "HPF005",
                    MessageConstants.CSV_VALIDATION_FAILED,
                    validationResult.errors?.join(", "),
                );
            }

            // Insert data in batches
            const insertedRows = await this.insertDataInBatches(validationResult.data, user);

            return {
                success: true,
                message: "Health plan features uploaded successfully",
                data: {
                    totalRows: validationResult.totalRows,
                    insertedRows,
                    errors: validationResult.errors,
                },
            };
        } catch (err) {
            this.logger.error("Error in uploadHealthPlanFeatures", { error: err, userId: user?.user });

            if (err.code && err.message) {
                throw err;
            }

            throw ResponseFormatter.getFormattedError("HPF006", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }

    private async parseAndValidateCsv(file: Express.Multer.File): Promise<ICsvValidationResult> {
        return new Promise((resolve, reject) => {
            const results: IHealthPlanFeaturesData[] = [];
            const errors: string[] = [];
            let rowCount = 0;
            let headers: string[] = [];

            const stream = Readable.from(file.buffer);

            stream
                .pipe(csvParser())
                .on("headers", (headerList: string[]) => {
                    headers = headerList.map((h) => h.trim());
                    this.validateHeaders(headers, errors);
                })
                .on("data", (data: any) => {
                    rowCount++;

                    if (rowCount > this.maxRows) {
                        errors.push(`Row ${rowCount}: Exceeds maximum allowed rows (${this.maxRows})`);
                        return;
                    }

                    try {
                        const validatedRow = this.validateAndTransformRow(data, rowCount, errors);
                        if (validatedRow) {
                            results.push(validatedRow);
                        }
                    } catch (error) {
                        errors.push(`Row ${rowCount}: ${error.message}`);
                    }
                })
                .on("end", () => {
                    if (rowCount === 0) {
                        errors.push("File is empty or contains only headers");
                    }

                    if (headers.length === 0) {
                        errors.push("No headers found in CSV file");
                    }

                    resolve({
                        isValid: errors.length === 0 && results.length > 0,
                        data: results,
                        totalRows: rowCount,
                        errors: errors.length > 0 ? errors : undefined,
                    });
                })
                .on("error", (error) => {
                    reject(new Error(`CSV parsing error: ${error.message}`));
                });
        });
    }

    private validateHeaders(headers: string[], errors: string[]): void {
        const missingHeaders = this.requiredColumns.filter(
            (required) => !headers.some((header) => header.toLowerCase() === required.toLowerCase()),
        );

        if (missingHeaders.length > 0) {
            errors.push(`Missing required columns: ${missingHeaders.join(", ")}`);
        }
    }

    private validateAndTransformRow(data: any, rowNumber: number, errors: string[]): IHealthPlanFeaturesData | null {
        try {
            // Check for required fields
            if (
                !data.plan_id ||
                !data.ncb_value ||
                !data.feature_list_1 ||
                !data.feature_list_2 ||
                !data.feature_list_3
            ) {
                errors.push(`Row ${rowNumber}: Missing required fields`);
                return null;
            }

            // Validate plan_id is not empty
            if (typeof data.plan_id !== "string" || data.plan_id.trim() === "") {
                errors.push(`Row ${rowNumber}: plan_id cannot be empty`);
                return null;
            }

            // Validate ncb_value is not empty
            if (typeof data.ncb_value !== "string" || data.ncb_value.trim() === "") {
                errors.push(`Row ${rowNumber}: ncb_value cannot be empty`);
                return null;
            }

            // Validate feature lists are not empty
            const featureFields = ["feature_list_1", "feature_list_2", "feature_list_3"];
            for (const field of featureFields) {
                if (typeof data[field] !== "string" || data[field].trim() === "") {
                    errors.push(`Row ${rowNumber}: ${field} cannot be empty`);
                    return null;
                }
            }

            return {
                plan_id: data.plan_id.trim(),
                ncb_value: data.ncb_value.trim(),
                feature_list_1: data.feature_list_1.trim(),
                feature_list_2: data.feature_list_2.trim(),
                feature_list_3: data.feature_list_3.trim(),
                si_upper_cap: data.si_upper_cap,
                si_calculation: data.si_calculation,
                uploaded_at: new Date(),
            };
        } catch (error) {
            errors.push(`Row ${rowNumber}: Data transformation error - ${error.message}`);
            return null;
        }
    }

    private async insertDataInBatches(data: IHealthPlanFeaturesData[], user: IAuthenticatedUser): Promise<number> {
        let totalInserted = 0;

        for (let i = 0; i < data.length; i += this.batchSize) {
            try {
                const batch = data.slice(i, i + this.batchSize);

                // Add user information to each record
                const batchWithUser = batch.map((record) => ({
                    ...record,
                    uploaded_by: user.user || "unknown",
                }));

                await this.healthPlanFeaturesRepository.createMany(batchWithUser);
                totalInserted += batch.length;

                this.logger.info(`Successfully inserted batch ${Math.floor(i / this.batchSize) + 1}`, {
                    batchSize: batch.length,
                    totalInserted,
                });
            } catch (error) {
                this.logger.error(`Error inserting batch ${Math.floor(i / this.batchSize) + 1}`, {
                    error: error.message,
                    batchStart: i,
                    batchSize: this.batchSize,
                });

                // Continue with next batch instead of failing completely
                continue;
            }
        }

        return totalInserted;
    }

    async getHealthPlanFeatures(planId?: string) {
        try {
            if (planId) {
                const features = await this.healthPlanFeaturesRepository.findOne(
                    { plan_id: planId },
                    {
                        plan_id: 1,
                        ncb_value: 1,
                        feature_list_1: 1,
                        feature_list_2: 1,
                        feature_list_3: 1,
                        si_upper_cap: 1,
                        si_calculation: 1,
                    },
                );
                return {
                    success: true,
                    data: features,
                };
            }

            // If no planId provided, return error or implement pagination
            throw ResponseFormatter.getFormattedError("HPF007", "Plan ID is required to fetch features");
        } catch (err) {
            if (err.code && err.message) {
                throw err;
            }
            throw ResponseFormatter.getFormattedError("HPF008", MessageConstants.INTERNAL_ERROR, JSON.stringify(err));
        }
    }
}
