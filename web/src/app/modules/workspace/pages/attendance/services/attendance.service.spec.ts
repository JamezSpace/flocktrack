import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../../platform/identity/enums/authState.enum';
import { AttendanceService } from './attendance.service';

describe('AttendanceService', () => {
  let service: AttendanceService;
  let http: HttpTestingController;
  const permissions = ['attendance.check_ins.record'];
  beforeEach(() => {
    permissions.splice(1);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            state: () => ({
              status: AuthStateEnum.READY,
              identity: { permissions },
            }),
          },
        },
      ],
    });
    service = TestBed.inject(AttendanceService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads a register by occurrence ID, including imported history without a time', async () => {
    permissions.push('attendance.check_ins.read');
    const id = signal<string | undefined>(undefined);
    const result = TestBed.runInInjectionContext(() => service.createRegisterResource(id));
    TestBed.tick();
    expect(result.status()).toBe('idle');
    id.set('archived');
    TestBed.tick();
    http.expectOne('/api/attendance/overview?occurrenceId=archived').flush({
      occurrence: { id: 'archived', name: 'Retreat', date: '2025-05-05', scheduledStartAt: null },
      history: [],
      checkIns: [],
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(result.value()).toMatchObject({ name: 'Retreat', timeLabel: '', date: '2025-05-05' });
  });

  it('shows the Lagos timeframe for a register with calendar access', async () => {
    permissions.push('attendance.check_ins.read', 'attendance.occurrences.read');
    const result = TestBed.runInInjectionContext(() =>
      service.createRegisterResource(() => 'event'),
    );
    TestBed.tick();
    const occurrence = {
      id: 'event',
      name: 'Retreat',
      date: '2030-05-05',
      scheduledStartAt: '2030-05-05T08:00:00Z',
    };
    http
      .expectOne('/api/attendance/overview?occurrenceId=event')
      .flush({ occurrence, history: [], checkIns: [] });
    http
      .expectOne('/api/attendance/occurrences/event')
      .flush({ ...occurrence, scheduledEndAt: '2030-05-05T10:00:00Z' });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(result.value()?.timeframe).toEqual('9:00 AM – 11:00 AM');
  });

  it('retains the actual recording instant, local date and operator across midnight', async () => {
    permissions.push('attendance.check_ins.read');
    const register = TestBed.runInInjectionContext(() =>
      service.createRegisterResource(() => 'night'),
    );
    TestBed.tick();
    http.expectOne('/api/attendance/overview?occurrenceId=night').flush({
      occurrence: {
        id: 'night',
        name: 'Vigil',
        date: '2030-05-05',
        scheduledStartAt: '2030-05-05T21:00:00Z',
      },
      history: [],
      checkIns: [
        {
          id: 'visit',
          name: 'A',
          personId: null,
          recordedAt: '2030-05-05T23:15:00Z',
          recordedBy: 'Operator',
        },
      ],
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(register.value()?.checkIns[0]).toMatchObject({
      recordedAt: '2030-05-05T23:15:00Z',
      dateLabel: 'May 6, 2030',
      timeLabel: '12:15 AM',
      recordedBy: 'Operator',
      classification: 'Provisional',
    });
  });

  it('does not request a register or overview with recording permission alone', () => {
    TestBed.runInInjectionContext(() => {
      const register = service.createRegisterResource(() => 'restricted');
      const overview = service.createOverviewResource();
      TestBed.tick();
      expect(register.status()).toBe('idle');
      expect(overview.status()).toBe('idle');
    });
  });

  it('uses delegated sessions only and handles no open check-in', async () => {
    const result = TestBed.runInInjectionContext(() => service.createOperatorResource());
    TestBed.tick();
    http.expectOne('/api/attendance/current').flush({}, { status: 409, statusText: 'Closed' });
    http.expectOne('/api/attendance/sessions').flush([{ id: 'a', openedAt: null }]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(result.value()?.current).toBeNull();
    expect(service.control(result.value()?.sessions[0])).toBe('open');
    expect(service.control(undefined)).toBeNull();
  });
});
