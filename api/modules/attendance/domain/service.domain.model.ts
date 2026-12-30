interface ServiceType {
    id: string;
    code: string;
    name: string;
    description: string | null;
    isActive: boolean;
}

interface ScheduleInput {
    weekday: number;
    startTime: string;
    endTime: string;
    effectiveFrom: string;
}

interface ServiceSchedule extends ScheduleInput {
    id: string;
    seriesId: string;
    serviceTypeId: string;
    effectiveUntil: string | null;
    discontinuedAt: Date | null;
}

interface OccurrenceTime {
    scheduledStartAt: string;
    scheduledEndAt: string;
}

type ServiceOccurrence = {
    id: string;
    name: string;
    serviceTypeId: string;
    originalDate: string;
    openedAt: Date | null;
    closedAt: Date | null;
    rescheduledAt: Date | null;
    cancelledAt: Date | null;
    cancellationReason: string | null;
} & (
    | { origin: "LEGACY"; scheduleId: null; status: "HISTORICAL"; scheduledStartAt: null; scheduledEndAt: null }
    | ({ status: "SCHEDULED" | "CANCELLED" | "SUPERSEDED"; scheduledStartAt: Date; scheduledEndAt: Date } & (
        | { origin: "ONE_OFF"; scheduleId: null }
        | { origin: "RECURRING"; scheduleId: string }
    ))
);

export type { ServiceType, ScheduleInput, ServiceSchedule, OccurrenceTime, ServiceOccurrence };
