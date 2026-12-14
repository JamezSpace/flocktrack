import { inject, resource, Service } from '@angular/core';
import { ApiClient } from '../../../../../core/api/api-client';
import {
  activeAttendanceService,
  sampleAttendanceHistory,
  type AttendanceServiceRegister,
} from '../data/attendance-register';
import { AttendanceOverviewData } from '../models/attendance-overview.model';

@Service()
export class AttendanceService {
  private readonly api = inject(ApiClient);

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
        const { date, checkedIn } = activeAttendanceService;

        return {
          activeService: activeAttendanceService,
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
          ? activeAttendanceService
          : null,
    });
  }
}
