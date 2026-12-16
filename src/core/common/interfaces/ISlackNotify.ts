export interface ISlackNotifyRequest {
    type: string;
    date: string;
    totalCount: number;
    successCount: number;
    failedCount: number;
}
