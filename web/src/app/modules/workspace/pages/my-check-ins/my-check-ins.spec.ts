import { toast } from '@spartan-ng/brain/sonner';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { MyCheckIns } from './my-check-ins';

describe('My check-ins', () => {
  stubLayoutApis();
  const url = '/api/attendance/my-check-ins';
  const row = {
    checkInId: 'visit',
    occurrenceId: 'service',
    serviceName: 'Sunday Service',
    serviceDate: '2027-01-03',
    open: false,
    attendeeName: 'Ada',
    recordedAt: '2027-01-03T07:12:00Z',
    status: 'CHECKED_IN',
  };
  async function setup(request = true) {
    const permissions = ['attendance.check_ins.record'];
    if (request) permissions.push('attendance.reversals.request_own');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            state: () => ({ status: AuthStateEnum.READY, identity: { id: 'op', permissions } }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MyCheckIns);
    const page: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .expectOne(url)
      .flush([
        row,
        { ...row, checkInId: 'pending', status: 'PENDING' },
        { ...row, checkInId: 'done', status: 'REVERSED' },
      ]);
    await fixture.whenStable();
    return { page, http, fixture };
  }
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('links back through the breadcrumb and labels the history button at every width', async () => {
    const { page } = await setup();
    expect(page.querySelector('nav a')?.getAttribute('href')).toBe('/workspace/check-in');
    expect(page.querySelector('nav [aria-current="page"]')?.textContent?.trim()).toBe(
      'My check-ins',
    );
    const history = page.querySelector('button[aria-label="Correction history"]');
    expect(history?.querySelector('ng-icon[name="lucideHistory"]')).toBeTruthy();
    expect(history?.textContent).toContain('Correction history');
  });

  it('shows historical dates and statuses without actions for a recorder without request permission', async () => {
    const { page } = await setup(false);
    expect(page.textContent).toContain('Jan 3, 2027');
    expect(page.textContent).toContain('8:12 AM');
    expect(page.textContent).toContain('Closed');
    expect(page.textContent).toContain('Correction pending');
    expect(page.textContent).toContain('Removed');
    expect(page.querySelector('tbody button')).toBeNull();
  });
  it('submits one reason from the attendee menu and refreshes the closed register', async () => {
    const { page, fixture, http } = await setup();
    const actions = page.querySelectorAll<HTMLButtonElement>('tbody button');
    expect(actions.length).toBe(1);
    actions[0].click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('button[hlmDropdownMenuItem]')!.click();
    await fixture.whenStable();
    expect(document.querySelector('hlm-sheet-content')?.textContent).toContain(
      "Request the removal of this check-in from the service's attendance record.",
    );
    const reason = document.querySelector<HTMLTextAreaElement>('hlm-sheet-content textarea')!;
    const send = [...document.querySelectorAll<HTMLButtonElement>('hlm-sheet-content button')].find(
      (b) => b.textContent.includes('Submit request'),
    )!;
    expect(send.disabled).toBe(true);
    reason.value = 'Wrong attendee';
    reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    send.click();
    send.click();
    const success = vi.spyOn(toast, 'success');
    const req = http.expectOne('/api/attendance/check-ins/visit/reversal-requests');
    expect(req.request.body).toEqual({ reason: 'Wrong attendee' });
    req.flush({ status: 'PENDING' });
    await Promise.resolve();
    fixture.detectChanges();
    http.expectOne(url).flush([{ ...row, status: 'PENDING' }]);
    await fixture.whenStable();
    expect(page.querySelector('tbody button')).toBeNull();
    expect(success).toHaveBeenCalledWith('Correction requested. Attendance remains valid until approved.');
    expect(page.textContent).not.toContain('Correction requested');
    success.mockRestore();
  });
});
