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

  it('requires confirmation before linking visits and refreshes the queue', async () => {
    const { fixture, http, page } = setup(['attendance.check_ins.reconcile']);
    http
      .expectOne(queue)
      .flush([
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
    expect(page.textContent).toContain('3 visits');
    page.querySelector<HTMLButtonElement>('article button')!.click();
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
