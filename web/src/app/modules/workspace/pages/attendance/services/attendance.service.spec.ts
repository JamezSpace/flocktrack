import { provideHttpClient } from '@angular/common/http';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { activeAttendanceService, sampleAttendanceHistory } from '../data/attendance-register';
import { AttendanceService, previewAttendance } from './attendance.service';

describe('AttendanceService', () => {
  let service: AttendanceService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{provide:previewAttendance,useValue:true}, provideHttpClient()] });
    service = TestBed.inject(AttendanceService);
  });

  it('loads the sample overview with the active service count in its history', async () => {
    const overview = TestBed.runInInjectionContext(() => service.createOverviewResource());
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();

    const { date, checkedIn } = activeAttendanceService;
    expect(overview.value()).toEqual({
      activeService: activeAttendanceService,
      history: [...sampleAttendanceHistory, { date, checkedIn }],
      isSample: true,
    });
  });

  it('waits for a service ID and resolves the matching sample register', async () => {
    const serviceId = signal<string | undefined>(undefined);
    const register = TestBed.runInInjectionContext(() => service.createRegisterResource(serviceId));
    TestBed.tick();
    expect(register.status()).toBe('idle');

    serviceId.set(activeAttendanceService.id);
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(register.value()).toEqual(activeAttendanceService);

    serviceId.set('unknown');
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(register.value()).toBeNull();
  });
});
