export type AttendanceClassification = 'Registered' | 'Provisional';

export interface AttendanceCheckIn {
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
