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

interface RecordedCheckIn {
    checkInId: string;
    occurrenceId: string;
    serviceName: string;
    serviceDate: string;
    open: boolean;
    attendeeName: string;
    recordedAt: Date;
    status: "CHECKED_IN" | "PENDING" | "REVERSED" | "REJECTED" | "DUPLICATE";
}

interface RegisterRow {
    id: string;
    name: string;
    personId: string | null;
    recordedBy: string;
    recordedAt: Date;
}

class AttendanceConflict extends Error {}
class InvalidCheckIn extends Error {}

export { AttendanceConflict, InvalidCheckIn };
export type { Candidate, QuickContact, RegistrationTask, RegisterRow, RecordedCheckIn };
