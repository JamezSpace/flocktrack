import type { MemberClassification } from '../../people/models/people-member.model';

export type AttendanceClassification = MemberClassification | 'Registered' | 'Provisional';

export interface AttendanceCheckIn {
  readonly id: string;
  readonly memberId?: string;
  readonly name: string;
  readonly initials: string;
  readonly classification: AttendanceClassification;
  readonly time: string;
  readonly timeLabel: string;
  readonly recordedBy: string;
}

export interface AttendanceServiceRegister {
  readonly id: string;
  readonly name: string;
  readonly date: string;
  readonly dateLabel: string;
  readonly time: string;
  readonly timeLabel: string;
  readonly checkedIn: number;
  readonly expected: number;
  readonly checkIns: readonly AttendanceCheckIn[];
}

export const sampleAttendanceHistory = [
  { date: '2026-10-26', checkedIn: 396 },
  { date: '2026-11-02', checkedIn: 413 },
  { date: '2026-11-09', checkedIn: 442 },
] as const;

export const activeAttendanceService: AttendanceServiceRegister = {
  id: 'sunday-service',
  name: 'Sunday Service',
  date: '2026-11-30',
  dateLabel: 'Nov 30, 2026',
  time: '08:00',
  timeLabel: '8:00 AM',
  checkedIn: 421,
  expected: 582,
  checkIns: [
    {
      id: 'oluwaseun-adeyemi',
      memberId: 'FVCU-0842',
      name: 'Oluwaseun Adeyemi',
      initials: 'OA',
      classification: 'Member',
      time: '09:12',
      timeLabel: '9:12 AM',
      recordedBy: 'Admin',
    },
    {
      id: 'blessing-eze',
      memberId: 'FVCU-0917',
      name: 'Blessing Eze',
      initials: 'BE',
      classification: 'Member',
      time: '09:10',
      timeLabel: '9:10 AM',
      recordedBy: 'Admin',
    },
    {
      id: 'john-olaniyan',
      memberId: 'FVCU-0765',
      name: 'John Olaniyan',
      initials: 'JO',
      classification: 'Member',
      time: '09:09',
      timeLabel: '9:09 AM',
      recordedBy: 'Admin',
    },
    {
      id: 'aisha-ibrahim',
      memberId: 'FVCU-1024',
      name: 'Aisha Ibrahim',
      initials: 'AI',
      classification: 'Worker',
      time: '09:07',
      timeLabel: '9:07 AM',
      recordedBy: 'Admin',
    },
    {
      id: 'daniel-tunde',
      memberId: 'FVCU-0981',
      name: 'Daniel Tunde',
      initials: 'DT',
      classification: 'Member',
      time: '09:05',
      timeLabel: '9:05 AM',
      recordedBy: 'Admin',
    },
  ],
};
