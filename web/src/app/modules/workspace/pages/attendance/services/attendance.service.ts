import { inject, resource, Service, signal } from '@angular/core';
import type { PeopleMember } from '../../people/models/people-member.model';
import { ApiClient } from '../../../../../core/api/api-client';
import {
  activeAttendanceService,
  sampleAttendanceHistory,
  type AttendanceServiceRegister,
} from '../data/attendance-register';
import { AttendanceOverviewData } from '../models/attendance-overview.model';

export function memberInitials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

@Service()
export class AttendanceService {
  private readonly api = inject(ApiClient);

  private readonly register = signal(activeAttendanceService);
  readonly activeService = this.register.asReadonly();

  checkIn(member: PeopleMember): boolean {
    const service = this.register();
    if (member.status !== 'Active' || service.checkIns.some(row => row.memberId === member.id)) return false;

    const now = new Date();
    const record = {
      id: member.id,
      memberId: member.id,
      name: member.name,
      initials: memberInitials(member.name),
      classification: member.classification,
      time: now.toTimeString().slice(0, 5),
      timeLabel: now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      recordedBy: 'Admin',
    };
    this.register.set({
      ...service,
      checkedIn: service.checkedIn + 1,
      checkIns: [record, ...service.checkIns],
    });
    return true;
  }

  /* comment appropriate methods depending on environment */
  // api fetch
  // createOverviewResource() {
  //   return this.api.getResource<AttendanceOverviewData>(
  //     () => ({
  //       url: '/api/attendance/overview',
  //     }),
  //   );
  // }

  // sample data use
  createOverviewResource() {
    return resource<AttendanceOverviewData, unknown>({
      loader: async () => {
        const activeService = this.register();
        const { date, checkedIn } = activeService;

        return {
          activeService,
          history: [...sampleAttendanceHistory, { date, checkedIn }],
          isSample: true,
        };
      },
    });
  }

  // api fetch
  // createRegisterResource(serviceId: () => string | undefined) {
  //   return this.api.getResource<AttendanceServiceRegister | null>(
  //     () => {
  //       const id = serviceId();

  //       return id === undefined
  //         ? undefined
  //         : { url: `/api/attendance/services/${id}/register` };
  //     },
  //   );
  // }

  createRegisterResource(serviceId: () => string | undefined) {
    return resource({
      params: serviceId,
      loader: async ({ params: id }): Promise<AttendanceServiceRegister | null> =>
        id === activeAttendanceService.id
          ? this.register()
          : null,
    });
  }
}
