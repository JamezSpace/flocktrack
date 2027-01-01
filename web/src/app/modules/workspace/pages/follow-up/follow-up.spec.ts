import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { FollowUp } from './follow-up';

describe('Registration follow-up', () => {
  stubLayoutApis();
  const queue = '/api/attendance/registration-tasks';
  const link = '/api/attendance/reconcile';
  function setup(permissions: string[]) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { state: () => ({ status: AuthStateEnum.READY, identity: { permissions } }) },
        },
      ],
    });
    const fixture = TestBed.createComponent(FollowUp);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    return { fixture, http, page: fixture.nativeElement as HTMLElement };
  }

  it('does not fetch contacts without reconciliation permission', () => {
    const { http } = setup(['people.persons.register']);
    http.expectNone(queue);
  });

  it('shows provisional attendance without requesting contacts or offering reconciliation', async () => {
    const { fixture, http, page } = setup(['attendance.check_ins.read']);
    http.expectOne('/api/attendance/overview').flush({
      occurrence: {
        id: 'vigil',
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
    await fixture.whenStable();
    expect(page.textContent).toContain('1 provisional check-in');
    expect(page.querySelector('app-register-person, tbody button')).toBeNull();
    expect(page.querySelector('a')?.getAttribute('href')).toContain('/vigil/check-ins');
    http.verify();
  });

  it('shows the registration queue with real contact details and refreshes the count', async () => {
    const { fixture, http, page } = setup([
      'attendance.check_ins.reconcile',
      'people.persons.register',
    ]);
    http.expectOne(queue).flush([
      {
        id: 'p',
        firstName: null,
        lastName: 'James',
        phoneNumber: '+2348031234567',
        firstSeen: '2026-12-30',
        visits: 1,
        priority: 'HIGH',
        personId: null,
      },
    ]);
    await fixture.whenStable();
    expect(page.querySelector('table[hlmTable] time')?.textContent).toContain('Dec 30, 2026');
    expect(page.querySelector('tbody a')?.getAttribute('href')).toBe('tel:+2348031234567');
    expect(page.querySelector('tbody app-register-person')).toBeTruthy();
    expect(page.textContent).toContain('1 attendee awaiting registration');
    page.querySelector<HTMLButtonElement>('hlm-card header button')!.click();
    fixture.detectChanges();
    http.expectOne(queue).flush([]);
    await fixture.whenStable();
    expect(page.textContent).not.toContain('High priority');
    http.verify();
  });

  it('requires confirmation before linking visits and refreshes the queue', async () => {
    const { fixture, http, page } = setup(['attendance.check_ins.reconcile']);
    http.expectOne(queue).flush([
      {
        id: 'pending',
        firstName: 'Ada',
        phoneNumber: '+2348031234567',
        visits: 3,
        personId: 'existing',
        personName: 'Ada Test',
      },
    ]);
    await fixture.whenStable();
    expect(page.querySelector('tbody tr td:nth-child(3)')?.textContent).toContain('3 visits');
    page.querySelector<HTMLButtonElement>('tbody button')!.click();
    await fixture.whenStable();
    http.expectNone(link);
    document.querySelector<HTMLButtonElement>('[hlmAlertDialogAction]')!.click();
    const request = http.expectOne(link);
    expect(request.request.body).toEqual({ provisionalId: 'pending', personId: 'existing' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    fixture.detectChanges();
    http.expectOne(queue).flush([]);
    await fixture.whenStable();
    expect(page.textContent).toContain('No outstanding registrations');
    http.verify();
  });
});
