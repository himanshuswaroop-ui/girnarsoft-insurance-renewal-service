import { IsNumber, IsOptional, IsString, ValidateNested, IsObject, IsBoolean } from "class-validator";
import { Type } from "class-transformer";

export class DashboardDateRangeDto {
    @IsOptional()
    @IsString()
    startDate?: string;

    @IsOptional()
    @IsString()
    endDate?: string;
}

export class DashboardFiltersDto {
    @IsOptional()
    @IsString()
    searchTerm?: string;

    @IsOptional()
    @ValidateNested()
    @Type(() => DashboardDateRangeDto)
    dateRange?: DashboardDateRangeDto;

    @IsOptional()
    @IsString()
    status?: string;

    @IsOptional()
    @IsString()
    productType?: string;
}

export class DashboardListingDto {
    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    page?: number;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    limit?: number;

    @IsOptional()
    @ValidateNested()
    @Type(() => DashboardFiltersDto)
    filters?: DashboardFiltersDto;
}

export class KPIObjectDto {
    totalCases: number;
    quoteNegotiation: number;
    paymentDone: number;
    winCases: number;
    lostCases: number;
}

export class TableRecordDto {
    id: string;
    clientName: string;
    productType: string;
    policyNumber: string;
    requestId: string;
    regionalZonal: string;
    expiryDate: string;
    submitDate: string;
    payoutStatus: string;
    actionUrl: string;
}

export class PaginationDto {
    currentPage: number;
    totalPages: number;
    totalRecords: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
}

export class TableDataDto {
    records: TableRecordDto[];
    pagination: PaginationDto;
}

export class DashboardResponseDataDto {
    kpi: KPIObjectDto;
    tableData: TableDataDto;
}

export class DashboardResponseDto {
    meta: {
        success: boolean;
        timestamp: string;
        error?: string;
    };
    data?: DashboardResponseDataDto;
}
