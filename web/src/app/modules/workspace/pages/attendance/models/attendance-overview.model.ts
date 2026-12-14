import { AttendanceServiceRegister } from "../data/attendance-register";

interface AttendanceOverviewData {
  readonly activeService: AttendanceServiceRegister | null;
  readonly history: readonly Pick<AttendanceServiceRegister, 'date' | 'checkedIn'>[];
  readonly isSample: boolean;
}

export type { AttendanceOverviewData };