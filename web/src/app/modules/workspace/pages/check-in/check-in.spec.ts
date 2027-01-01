import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { CheckIn } from './check-in';

describe('CheckIn', () => {
  stubLayoutApis();
  let fixture: ComponentFixture<CheckIn>;
  let http: HttpTestingController;
  let page: HTMLElement;
  const input = (element: HTMLInputElement, value: string) => {
    element.value = value;
    element.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  async function search(term: string, rows: unknown[]) {
    input(page.querySelector('input')!, term);
    await vi.waitFor(() =>
      expect(
        http.match('/api/attendance/search?occurrenceId=one').map((request) => {
          expect(request.request.body.query).toBe(term);
          request.flush(rows);
          return true;
        }),
      ).toEqual([true]),
    );
    await fixture.whenStable();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            state: () => ({
              status: AuthStateEnum.READY,
              identity: {
                id: 'operator',
                permissions: ['attendance.check_ins.record', 'attendance.reversals.request_own'],
              },
            }),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CheckIn);
    page = fixture.nativeElement;
    fixture.detectChanges();
    http
      .expectOne('/api/attendance/current')
      .flush({ id: 'one', name: 'Meeting', scheduledStartAt: '2030-01-01T12:00:00Z' });
    http.expectOne('/api/attendance/sessions').flush([]);
    await fixture.whenStable();
  });
  afterEach(() => http.verify());

  it('shows only search in the check-in area before typing', () => {
    expect(page.querySelectorAll('main input')).toHaveLength(1);
    expect(page.querySelector('main button')).toBeNull();
    expect(page.querySelector('main section, main ul, main form')).toBeNull();
  });

  it('prefills a missing name, validates the phone and resets after saving', async () => {
    await search('Ada', []);
    expect(page.textContent).toContain('No matching person found');
    expect(page.textContent).not.toContain('Register Person');
    page.querySelector<HTMLButtonElement>('section button')!.click();
    await fixture.whenStable();
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    const fields = form.querySelectorAll('input');
    expect(fields[0].value).toBe('Ada');
    form.requestSubmit();
    http.expectNone('/api/attendance/quick-check-ins?occurrenceId=one');
    input(fields[0], '  ');
    input(fields[2], '08031234567');
    form.requestSubmit();
    http.expectNone('/api/attendance/quick-check-ins?occurrenceId=one');
    input(fields[1], 'Bello');
    form.requestSubmit();
    form.requestSubmit();
    const request = http.expectOne('/api/attendance/quick-check-ins?occurrenceId=one');
    expect(request.request.body).toEqual({
      firstName: null,
      lastName: 'Bello',
      phoneNumber: '08031234567',
    });
    request.flush({ id: 'visit' });
    await Promise.resolve();
    await fixture.whenStable();
    expect(page.querySelector('input')!.value).toBe('');
    expect(page.textContent).toContain('Bello checked in');
    expect(page.querySelector('[role="status"] ng-icon[name="lucideCheck"]')).not.toBeNull();
  });

  it('returns to search for a known phone instead of adding a second record', async () => {
    await search('Ada', []);
    page.querySelector<HTMLButtonElement>('section button')!.click();
    await fixture.whenStable();
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    input(form.querySelector<HTMLInputElement>('[type="tel"]')!, '08031234567');
    form.requestSubmit();
    http
      .expectOne('/api/attendance/quick-check-ins?occurrenceId=one')
      .flush({}, { status: 409, statusText: 'Conflict' });
    await vi.waitFor(() => {
      const request = http.expectOne('/api/attendance/search?occurrenceId=one');
      expect(request.request.body).toEqual({ query: '08031234567' });
      request.flush([
        { kind: 'registered', id: 'person', name: 'Ada', phoneSuffix: '4567', checkedIn: true },
      ]);
    });
    await fixture.whenStable();
    expect(page.querySelector('li')?.textContent).toContain('Checked in');
    expect(page.querySelector('li button')).toBeNull();
    http.expectNone('/api/attendance/check-ins?occurrenceId=one');
  });

  it.each(['registered', 'provisional'])('checks in a %s result once', async (kind) => {
    await search('08031234567', [
      { kind, name: 'Ada', phoneSuffix: '4567', id: 'contact', checkedIn: false },
    ]);
    expect(page.textContent).not.toContain('Quick check-in');
    const action = page.querySelector<HTMLButtonElement>('li button')!;
    action.click();
    fixture.detectChanges();
    if (kind === 'provisional') {
      http.expectNone('/api/attendance/check-ins?occurrenceId=one');
      expect(action.textContent).toContain('Confirm match');
      action.click();
    }
    action.click();
    const request = http.expectOne('/api/attendance/check-ins?occurrenceId=one');
    expect(request.request.body).toEqual({ id: 'contact', kind });
    request.flush({ id: 'visit' });
    await Promise.resolve();
    await fixture.whenStable();
    expect(page.textContent).toContain('Ada checked in');
    expect(page.textContent).not.toContain('Request correction');
    expect(page.querySelector('[role="status"] ng-icon[name="lucideCheck"]')).not.toBeNull();
    expect(page.querySelector('input')!.value).toBe('');
  });

  const current = { id: 'one', name: 'Meeting', scheduledStartAt: '2030-01-01T12:00:00Z' };
  const attendee = {
    kind: 'registered',
    id: 'person',
    name: 'Ada',
    checkedIn: false,
    phoneSuffix: '1234',
  };
  async function reload(open: boolean, delegated = false) {
    document.dispatchEvent(new Event('visibilitychange'));
    fixture.detectChanges();
    const request = http.expectOne('/api/attendance/current');
    if (open) request.flush(current);
    else request.flush({}, { status: 409, statusText: 'Closed' });
    http
      .expectOne('/api/attendance/sessions')
      .flush(delegated ? [{ ...current, openedAt: open ? current.scheduledStartAt : null }] : []);
    await fixture.whenStable();
  }

  it('keeps an active search through refresh and removes stale results on closure', async () => {
    await search('Ada', [attendee]);
    await reload(true);
    expect(page.querySelector('input')!.value).toBe('Ada');
    expect(page.querySelector('li')).toBeTruthy();
    await reload(false);
    expect(page.textContent).toContain('Check-in is closed');
    expect(page.querySelector('input')!.disabled).toBe(true);
    expect(page.querySelector('li')).toBeNull();
    await reload(true);
    expect(page.querySelector('input')!.value).toBe('');
    expect(page.querySelector('input')!.disabled).toBe(false);
  });

  it('refreshes the closed state in place and restores search when check-in opens', async () => {
    await reload(false);
    expect(page.querySelector('header')?.textContent).toContain('Check-in closed');
    expect(page.textContent).toContain('Waiting for the attendance manager');
    expect(page.textContent).toContain('Updates automatically.');
    const refresh = page.querySelector<HTMLButtonElement>('section button')!;
    expect(refresh.textContent).toContain('Refresh status');
    refresh.click();
    fixture.detectChanges();
    http.expectOne('/api/attendance/current').flush(current);
    http.expectOne('/api/attendance/sessions').flush([]);
    await fixture.whenStable();
    expect(page.querySelector('#closed-title')).toBeNull();
    expect(page.querySelector('input')!.disabled).toBe(false);
  });

  it('closes the quick form when the service changes', async () => {
    await search('Ada', []);
    page.querySelector<HTMLButtonElement>('section button')!.click();
    await fixture.whenStable();
    await reload(false);
    expect(document.querySelector('hlm-sheet-content form')).toBeNull();
    expect(page.textContent).toContain('Check-in is closed');
  });

  it('shows controls only while delegated for this occurrence', async () => {
    const control = () => page.querySelector('app-check-in-control');
    expect(control()).toBeNull();
    await reload(true, true);
    expect(control()?.textContent).toContain('Close check-in');
    await reload(true);
    expect(control()).toBeNull();
    await reload(false, true);
    expect(control()?.textContent).toContain('Open check-in');
  });

  it('marks a concurrent duplicate without submitting again', async () => {
    await search('Ada', [attendee]);
    page.querySelector<HTMLButtonElement>('li button')!.click();
    http
      .expectOne('/api/attendance/check-ins?occurrenceId=one')
      .flush(
        { message: 'Already checked in for this service.' },
        { status: 409, statusText: 'Conflict' },
      );
    await Promise.resolve();
    await fixture.whenStable();
    expect(page.textContent).toContain('Ada is already checked in.');
    expect(page.querySelector('li button')).toBeNull();
  });

  it('refreshes immediately if a service closes during submission', async () => {
    await search('Ada', [attendee]);
    page.querySelector<HTMLButtonElement>('li button')!.click();
    http
      .expectOne('/api/attendance/check-ins?occurrenceId=one')
      .flush(
        { message: 'Check-in is not open for this occurrence.' },
        { status: 409, statusText: 'Conflict' },
      );
    await Promise.resolve();
    fixture.detectChanges();
    http.expectOne('/api/attendance/current').flush({}, { status: 409, statusText: 'Closed' });
    http.expectOne('/api/attendance/sessions').flush([]);
    await fixture.whenStable();
    expect(page.textContent).toContain('Check-in is closed');
    expect(page.querySelector('input')!.disabled).toBe(true);
  });

  it('shows a failed submission and rechecks the attendee before a retry', async () => {
    await search('Ada', [attendee]);
    page.querySelector<HTMLButtonElement>('li button')!.click();
    http
      .expectOne('/api/attendance/check-ins?occurrenceId=one')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    await vi.waitFor(() => {
      http.expectOne('/api/attendance/search?occurrenceId=one').flush([attendee]);
    });
    await fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toContain(
      'Could not confirm attendance',
    );
    expect(page.querySelector<HTMLButtonElement>('li button')?.disabled).toBe(false);
  });
});
