interface QuickContact {
    firstName: string | null;
    middleName: string | null;
    lastName: string | null;
    phoneNumber: string;
}

interface Candidate {
    id: string;
    name: string;
    kind: "registered" | "provisional";
    phoneSuffix: string;
    checkedIn: boolean;
}

interface RegistrationTask extends QuickContact {
    id: string;
    priority: "HIGH";
    visits: number;
    firstSeen: string;
    personId: string | null;
    personName: string | null;
}

const CheckInEntryType = {
    REGULAR: "REGULAR",
    LATE: "LATE"
} as const;

type CheckInEntry =
    | { entryType: typeof CheckInEntryType.REGULAR; lateReason: null }
    | { entryType: typeof CheckInEntryType.LATE; lateReason: string };

type CheckIn = CheckInEntry & {
    id: string;
    occurrenceId: string;
    personId: string | null;
    provisionalId: string | null;
    recordedBy: string;
    recordedAt: Date;
    duplicateOf: string | null;
    reversalId: string | null;
    isEffective: boolean;
};

interface RecordedCheckIn extends Pick<CheckIn, "occurrenceId" | "recordedAt"> {
    checkInId: string;
    serviceName: string;
    serviceDate: string;
    open: boolean;
    attendeeName: string;
    status: "CHECKED_IN" | "PENDING" | "REVERSED" | "REJECTED" | "DUPLICATE";
}

type RegisterRow = CheckInEntry & Pick<CheckIn, "id" | "personId" | "recordedAt"> & {
    recordedById: string;
    name: string;
    recordedBy: string;
};

class AttendanceConflict extends Error {}
class InvalidCheckIn extends Error {}

export { CheckInEntryType, AttendanceConflict, InvalidCheckIn };
export type { CheckIn, CheckInEntry, Candidate, QuickContact, RegistrationTask, RegisterRow, RecordedCheckIn };
