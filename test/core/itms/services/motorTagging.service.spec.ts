import { BadRequestException } from "@nestjs/common";
import { MotorTaggingService } from "../../../../src/core/itms/services/motorTagging.service";

describe("MotorTaggingService", () => {
    let service: MotorTaggingService;
    let tblTicketInsuranceUcdRepository: { createQueryBuilder: jest.Mock };
    let tblReportEventsRepository: { createQueryBuilder: jest.Mock };
    let motorTaggingEventReconLeadRepository: { bulkWrite: jest.Mock };
    let ucdQueryBuilder: Record<string, jest.Mock>;
    let reportEventsQueryBuilder: Record<string, jest.Mock>;
    let logger: { info: jest.Mock; error: jest.Mock };

    beforeEach(() => {
        ucdQueryBuilder = {
            select: jest.fn().mockReturnThis(),
            addSelect: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            getRawMany: jest.fn(),
        };
        reportEventsQueryBuilder = {
            select: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            getQuery: jest.fn().mockReturnValue("SELECT 1 FROM tbl_report_events re WHERE re.ticket_id = u.ticket_id"),
        };
        tblTicketInsuranceUcdRepository = {
            createQueryBuilder: jest.fn().mockReturnValue(ucdQueryBuilder),
        };
        tblReportEventsRepository = {
            createQueryBuilder: jest.fn().mockReturnValue(reportEventsQueryBuilder),
        };
        motorTaggingEventReconLeadRepository = {
            bulkWrite: jest.fn(),
        };
        logger = {
            info: jest.fn(),
            error: jest.fn(),
        };

        service = new MotorTaggingService(
            tblTicketInsuranceUcdRepository as any,
            tblReportEventsRepository as any,
            motorTaggingEventReconLeadRepository as any,
            logger as any,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("resolves the default run date to yesterday in Asia/Kolkata", () => {
        jest.useFakeTimers("modern" as any);
        jest.setSystemTime(new Date("2026-06-10T06:00:00.000Z"));

        const dateRange = service.getDateRange();

        expect(dateRange).toEqual({
            runDate: "2026-06-09",
            targetStart: "2026-06-09 00:00:00",
            targetEnd: "2026-06-10 00:00:00",
        });
    });

    it("resolves an explicit backfill date to that Asia/Kolkata day", () => {
        const dateRange = service.getDateRange("2026-06-08");

        expect(dateRange).toEqual({
            runDate: "2026-06-08",
            targetStart: "2026-06-08 00:00:00",
            targetEnd: "2026-06-09 00:00:00",
        });
    });

    it("rejects invalid dates", () => {
        expect(() => service.getDateRange("2026-02-31")).toThrow(BadRequestException);
    });

    it("runs the expected repository query with bound date params and skips Mongo when no rows are returned", async () => {
        ucdQueryBuilder.getRawMany.mockResolvedValue([]);

        const response = await service.reconcileMissingReportEvents({ date: "2026-06-09" });

        expect(tblReportEventsRepository.createQueryBuilder).toHaveBeenCalledWith("re");
        expect(reportEventsQueryBuilder.select).toHaveBeenCalledWith("1");
        expect(reportEventsQueryBuilder.where).toHaveBeenCalledWith("re.ticket_id = u.ticket_id");
        expect(tblTicketInsuranceUcdRepository.createQueryBuilder).toHaveBeenCalledWith("u");
        expect(ucdQueryBuilder.select).toHaveBeenCalledWith("CAST(u.ticket_id AS CHAR)", "ticketId");
        expect(ucdQueryBuilder.addSelect).toHaveBeenCalledWith("CAST(u.policy_id AS CHAR)", "policyId");
        expect(ucdQueryBuilder.addSelect).toHaveBeenCalledWith("CAST(u.post_policy_id AS CHAR)", "postPolicyId");
        expect(ucdQueryBuilder.addSelect).toHaveBeenCalledWith("u.booking_date", "bookingDate");
        expect(ucdQueryBuilder.addSelect).toHaveBeenCalledWith("CAST(u.updated_timestamp AS CHAR)", "updatedTimestamp");
        expect(ucdQueryBuilder.addSelect).toHaveBeenCalledWith(
            "FROM_UNIXTIME(LEFT(u.updated_timestamp, 10))",
            "triggerUpdatedAt",
        );
        expect(ucdQueryBuilder.where).toHaveBeenCalledWith("u.post_policy_id IS NOT NULL");
        expect(ucdQueryBuilder.andWhere).toHaveBeenCalledWith("u.booking_date >= :targetStart", {
            targetStart: "2026-06-09 00:00:00",
        });
        expect(ucdQueryBuilder.andWhere).toHaveBeenCalledWith("u.booking_date < :targetEnd", {
            targetEnd: "2026-06-10 00:00:00",
        });
        expect(ucdQueryBuilder.andWhere).toHaveBeenCalledWith(
            "NOT EXISTS (SELECT 1 FROM tbl_report_events re WHERE re.ticket_id = u.ticket_id)",
        );
        expect(motorTaggingEventReconLeadRepository.bulkWrite).not.toHaveBeenCalled();
        expect(response).toMatchObject({
            success: true,
            runDate: "2026-06-09",
            fetched: 0,
            inserted: 0,
            failed: 0,
        });
    });

    it("maps ITMS rows into insert-only Mongo operations", async () => {
        const bookingDate = new Date("2026-06-09T05:00:00.000Z");
        const triggerUpdatedAt = new Date("2026-06-09T06:00:00.000Z");
        ucdQueryBuilder.getRawMany.mockResolvedValue([
            {
                ticketId: "123456789012345678",
                policyId: 987,
                postPolicyId: "456789012345678901",
                bookingDate,
                updatedTimestamp: 1780984800000,
                triggerUpdatedAt,
            },
        ]);
        motorTaggingEventReconLeadRepository.bulkWrite.mockResolvedValue({ insertedCount: 1 });

        const response = await service.reconcileMissingReportEvents({ date: "2026-06-09" });
        const operations = motorTaggingEventReconLeadRepository.bulkWrite.mock.calls[0][0];

        expect(motorTaggingEventReconLeadRepository.bulkWrite).toHaveBeenCalledTimes(1);
        expect(operations).toHaveLength(1);
        expect(operations[0].insertOne.document).toEqual({
            ticketId: "123456789012345678",
            policyId: "987",
            postPolicyId: "456789012345678901",
            bookingDate,
            updatedTimestamp: "1780984800000",
            triggerUpdatedAt,
            runDate: "2026-06-09",
        });
        expect(response).toMatchObject({
            success: true,
            fetched: 1,
            inserted: 1,
            failed: 0,
        });
    });
});
