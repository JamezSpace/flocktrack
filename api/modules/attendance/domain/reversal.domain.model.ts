import type { CheckInEntry } from "./attendance.model.ts";

const ReversalStatus = {
    DIRECT: "DIRECT",
    PENDING: "PENDING",
    APPROVED: "APPROVED",
    REJECTED: "REJECTED"
} as const;

type ReversalDecision = typeof ReversalStatus.APPROVED | typeof ReversalStatus.REJECTED;

type CheckInReversal = {
    id: string;
    checkInId: string;
    initiatedBy: string;
    initiatedAt: Date;
    reason: string;
} & (
    | {
        status: typeof ReversalStatus.PENDING | typeof ReversalStatus.DIRECT;
        reviewedBy: null;
        reviewedAt: null;
        reviewReason: null;
    }
    | { status: ReversalDecision; reviewedBy: string; reviewedAt: Date; reviewReason: string }
);

interface ReversalFilter {
    status?: CheckInReversal["status"];
    checkInId?: string;
    occurrenceId?: string;
}

type ReversalDetails = CheckInReversal & {
    entry?: CheckInEntry & { personId: string | null };
    occurrenceId: string;
    serviceName: string;
    attendeeName: string;
    recordedAt: Date;
    recordedBy: string;
    recordedByName: string;
    initiatedByName: string;
    reviewedByName: string | null;
    isEffective: boolean;
    duplicateOf: string | null;
};

class ReversalNotFound extends Error {}
class ReversalConflict extends Error {}
class InvalidReversal extends Error {}

export { ReversalStatus, ReversalNotFound, ReversalConflict, InvalidReversal };
export type { CheckInReversal, ReversalDecision, ReversalFilter, ReversalDetails };
