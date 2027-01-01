export type AttendanceClassification = 'Registered' | 'Provisional';

export interface AttendanceCheckIn {
  readonly entryType?: 'REGULAR' | 'LATE';
  readonly lateReason?: string | null;
  readonly id: string;
  readonly memberId?: string;
  readonly name: string;
  readonly initials: string;
  readonly classification: AttendanceClassification;
  readonly recordedAt: string;
  readonly dateLabel: string;
  readonly timeLabel: string;
  readonly recordedBy: string;
}

export interface AttendanceServiceRegister {
  readonly closed?: boolean;
  readonly closedAt?: string | null;
  readonly checkInStatus?: 'NOT_OPEN' | 'OPEN' | 'CLOSED' | null;
  readonly id: string;
  readonly name: string;
  readonly date: string;
  readonly dateLabel: string;
  readonly time: string;
  readonly timeframe?: string;
  readonly timeLabel: string;
  readonly checkedIn: number;
  readonly provisionalCount: number;
  readonly checkIns: readonly AttendanceCheckIn[];
}

export interface RecordedCheckIn {
  checkInId: string;
  occurrenceId: string;
  serviceName: string;
  serviceDate: string;
  open: boolean;
  attendeeName: string;
  recordedAt: string;
  status: 'CHECKED_IN' | 'PENDING' | 'REVERSED' | 'REJECTED' | 'DUPLICATE';
}

export interface Candidate {
  id: string;
  name: string;
  kind: 'registered' | 'provisional';
  phoneSuffix: string;
  checkedIn: boolean;
}
