import type { AttendanceServiceRegister } from '../data/attendance-register';
import type { Occurrence } from '../../service-configuration/service-configuration.model';

type Session = Pick<Occurrence, 'id' | 'name' | 'openedAt'> & {
  scheduledStartAt: string;
  scheduledEndAt: string;
};
type HistoryEntry = Pick<AttendanceServiceRegister, 'id' | 'name' | 'date' | 'checkedIn'>;
type ServiceDetails = Pick<
  AttendanceServiceRegister,
  'id' | 'name' | 'date' | 'dateLabel' | 'time' | 'timeLabel'
>;

interface AttendanceOverviewData {
  readonly activeService: AttendanceServiceRegister | null;
  readonly history: readonly HistoryEntry[];
  readonly sessions: readonly Session[];
  readonly sessionsError: boolean;
}

export type { AttendanceOverviewData, HistoryEntry, Session, ServiceDetails };
