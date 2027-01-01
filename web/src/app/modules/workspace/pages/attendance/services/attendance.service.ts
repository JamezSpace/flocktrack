import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, resource, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../../../core/api/api-client';
import { AuthStateEnum } from '../../../../../platform/identity/enums/authState.enum';
import { AuthService } from '../../../../../platform/identity/services/auth/auth.service';
import {
  localDate,
  occurrenceTimeframe,
  localTime,
  type Occurrence,
  type ServiceType,
} from '../../service-configuration/service-configuration.model';
import type {
  AttendanceServiceRegister,
  Candidate,
  RecordedCheckIn,
} from '../data/attendance-register';
import type {
  AttendanceOverviewData,
  HistoryEntry,
  Session,
  ServiceDetails,
} from '../models/attendance-overview.model';

const endpoint = '/api/attendance/';
type Summary = Pick<Occurrence, 'id' | 'name' | 'scheduledStartAt'>;
interface Overview {
  occurrence:
    (Summary & Pick<AttendanceServiceRegister, 'date' | 'closedAt' | 'checkInStatus'>) | null;
  history: AttendanceOverviewData['history'];
  checkIns: {
    id: string;
    personId: string | null;
    name: string;
    recordedAt: string;
    recordedBy: string;
    entryType?: 'REGULAR' | 'LATE';
    lateReason?: string | null;
  }[];
}

function memberInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Lagos',
  dateStyle: 'medium',
});
const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Lagos',
  hour: 'numeric',
  minute: '2-digit',
});

function serviceDetails(item: Summary & { date?: string }): ServiceDetails {
  const start = item.scheduledStartAt ? new Date(item.scheduledStartAt) : null;
  const date = start ? localDate.format(start) : item.date!;
  return {
    id: item.id,
    name: item.name,
    date,
    dateLabel: dateFormat.format(new Date(date)),
    time: start ? localTime.format(start) : '',
    timeLabel: start ? clock.format(start) : '',
  };
}

function register(result: Overview): AttendanceServiceRegister | null {
  if (!result.occurrence) return null;
  return {
    ...serviceDetails(result.occurrence),
    checkInStatus: result.occurrence.checkInStatus ?? null,
    closedAt: result.occurrence.closedAt ?? null,
    closed: result.occurrence.checkInStatus === 'CLOSED' && !!result.occurrence.closedAt,
    checkedIn: result.checkIns.length,
    provisionalCount: result.checkIns.filter((row) => row.personId === null).length,
    checkIns: result.checkIns.map((row) => ({
      id: row.id,
      name: row.name,
      initials: memberInitials(row.name),
      recordedAt: row.recordedAt,
      dateLabel: dateFormat.format(new Date(row.recordedAt)),
      timeLabel: clock.format(new Date(row.recordedAt)),
      classification: row.personId ? 'Registered' : 'Provisional',
      recordedBy: row.recordedBy,
      entryType: row.entryType,
      lateReason: row.lateReason,
    })),
  };
}

@Service()
export class AttendanceService {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthService);
  private readonly permissions = computed(() => {
    const state = this.auth.state();
    return state.status === AuthStateEnum.READY ? state.identity.permissions : [];
  });
  private has(action: string) {
    return this.permissions().includes('attendance.check_ins.' + action);
  }
  readonly canRecordLate = computed(() => this.has('record_late'));
  readonly recorder = computed(() => {
    const state = this.auth.state();
    return state.status === AuthStateEnum.READY ? state.identity.id : undefined;
  });

  searchLate(id: string, query: string) {
    return this.api.post<Candidate[]>(
      endpoint + 'occurrences/' + encodeURIComponent(id) + '/late-check-ins/search',
      { query },
    );
  }

  recordLate(
    id: string,
    target:
      | Pick<Candidate, 'kind' | 'id'>
      | {
          contact: { firstName: string | null; lastName: string | null; phoneNumber: string };
        },
    reason: string,
  ) {
    return firstValueFrom(
      this.api.post<{ id: string }>(
        endpoint + 'occurrences/' + encodeURIComponent(id) + '/late-check-ins',
        { ...target, reason },
      ),
    );
  }

  readonly canListSessions = computed(() => this.has('delegate') || this.has('record'));

  control(session: Session | undefined): 'open' | 'close' | null {
    if (!session) return null;
    const action = session.openedAt ? 'close' : 'open';
    // /sessions returns only explicit grants for operators and all sessions for managers.
    return this.has(action) || (!this.has('delegate') && this.has('record')) ? action : null;
  }

  transition(id: string, action: 'open' | 'close') {
    return firstValueFrom(
      this.api.post(endpoint + 'occurrences/' + encodeURIComponent(id) + '/' + action, {}),
    );
  }

  private async sessions(allowed: boolean) {
    if (!allowed) return { sessions: [], sessionsError: false };
    try {
      return {
        sessions: await firstValueFrom(this.api.get<Session[]>(endpoint + 'sessions')),
        sessionsError: false,
      };
    } catch {
      return { sessions: [], sessionsError: true };
    }
  }

  private readonly canReadCalendar = computed(
    () => this.has('read') && this.permissions().includes('attendance.occurrences.read'),
  );

  createHistoryCalendar(history: () => readonly HistoryEntry[]) {
    const occurrences = this.api.getResource<Occurrence[]>(() => {
      const dates = history()
        .map((item) => item.date)
        .sort();
      if (!this.canReadCalendar() || !dates.length) return undefined;
      return {
        url: endpoint + 'occurrences',
        params: { from: dates[0], until: dates[dates.length - 1] },
      };
    });
    const types = this.api.getResource<ServiceType[]>(() =>
      this.canReadCalendar() &&
      history().length &&
      this.permissions().includes('attendance.service_types.read')
        ? { url: endpoint + 'service-types' }
        : undefined,
    );
    return { occurrences, types };
  }

  createOverviewResource(includeControls = true) {
    return resource({
      params: () => (this.has('read') ? includeControls && this.canListSessions() : undefined),
      loader: async ({ params }): Promise<AttendanceOverviewData> => {
        const [result, access] = await Promise.all([
          firstValueFrom(this.api.get<Overview>(endpoint + 'overview')),
          this.sessions(params),
        ]);
        return { ...access, activeService: register(result), history: result.history };
      },
    });
  }

  createMyCheckInsResource(enabled: () => boolean) {
    return this.api.getResource<RecordedCheckIn[]>(() =>
      enabled() && this.has('record') ? { url: endpoint + 'my-check-ins' } : undefined,
    );
  }

  createOperatorResource(refresh: () => number = () => 0) {
    return resource({
      // Manager sessions are not scoped to explicit operator grants.
      params: () => ({
        refresh: refresh(),
        delegated: this.has('record') && !this.has('delegate'),
      }),
      loader: async ({ params }) => {
        const [current, access] = await Promise.all([
          firstValueFrom(this.api.get<Summary>(endpoint + 'current')).catch((error: unknown) => {
            if (error instanceof HttpErrorResponse && error.status === 409) return null;
            throw error;
          }),
          this.sessions(params.delegated),
        ]);
        return { ...access, current };
      },
    });
  }

  createRegisterResource(serviceId: () => string | undefined, includeTimeframe = true) {
    return resource({
      params: () => {
        const id = serviceId();
        return id && this.has('read')
          ? {
              id: encodeURIComponent(id),
              calendar: includeTimeframe && this.canReadCalendar(),
            }
          : undefined;
      },
      loader: async ({ params: { id, calendar } }) => {
        try {
          const [result, details] = await Promise.all([
            firstValueFrom(this.api.get<Overview>(endpoint + 'overview?occurrenceId=' + id)),
            calendar
              ? firstValueFrom(this.api.get<Occurrence>(endpoint + 'occurrences/' + id)).catch(
                  () => null,
                )
              : null,
          ]);
          const attendance = register(result);
          if (!attendance || !details?.scheduledStartAt || !details.scheduledEndAt)
            return attendance;
          return {
            ...attendance,
            timeframe: occurrenceTimeframe(
              new Date(details.scheduledStartAt),
              new Date(details.scheduledEndAt),
            ),
          };
        } catch (error) {
          if (error instanceof HttpErrorResponse && error.status === 409) return null;
          throw error;
        }
      },
    });
  }
}
export { memberInitials, serviceDetails, dateFormat, clock };
