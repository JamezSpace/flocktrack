import { inject, InjectionToken, resource, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../../../core/api/api-client';
import {
  activeAttendanceService,
  sampleAttendanceHistory,
  type AttendanceServiceRegister,
} from '../data/attendance-register';
import type { AttendanceOverviewData } from '../models/attendance-overview.model';

interface Overview {
  date: string;
  history: { date: string; checkedIn: number }[];
  checkIns: {
    id: string;
    personId: string | null;
    name: string;
    recordedAt: string;
    recordedBy: string;
  }[];
}

const previewAttendance = new InjectionToken<boolean>('Preview attendance', {
  factory: () => false,
});

function memberInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

@Service()
export class AttendanceService {
  private readonly api = inject(ApiClient);
  private readonly preview = inject(previewAttendance);

  private async load(): Promise<AttendanceOverviewData> {
    if (this.preview) {
      const { date, checkedIn } = activeAttendanceService;
      return {
        activeService: activeAttendanceService,
        history: [...sampleAttendanceHistory, { date, checkedIn }],
        isSample: true,
      };
    }
    const result = await firstValueFrom(this.api.get<Overview>('/api/attendance/overview'));
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Lagos',
      hour: '2-digit',
      minute: '2-digit',
    });
    const activeService: AttendanceServiceRegister = {
      id: 'sunday-service',
      name: 'Sunday Service',
      date: result.date,
      dateLabel: new Date(result.date).toLocaleDateString('en-US', {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }),
      time: '08:00',
      timeLabel: '8:00 AM',
      expected: 0,
      checkedIn: result.checkIns.length,
      checkIns: result.checkIns.map((row) => {
        const time = clock.format(new Date(row.recordedAt));
        return {
          id: row.id,
          name: row.name,
          initials: memberInitials(row.name),
          time,
          timeLabel: time,
          classification: row.personId ? 'Registered' : 'Provisional',
          recordedBy: row.recordedBy,
        };
      }),
    };
    return { activeService, history: result.history, isSample: false };
  }

  createOverviewResource() {
    return resource({ loader: () => this.load() });
  }

  createRegisterResource(serviceId: () => string | undefined) {
    return resource({
      params: serviceId,
      loader: async ({ params: id }) =>
        id === 'sunday-service' ? (await this.load()).activeService : null,
    });
  }
}
export { memberInitials, previewAttendance };
