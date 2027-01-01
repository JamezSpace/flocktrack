import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { toast } from '@spartan-ng/brain/sonner';
import { of } from 'rxjs';
import { AuthService } from '../../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../../testing/stub-layout-apis';
import { ServiceCheckIns } from '../views/service-check-ins/service-check-ins';

describe('Late recording in the register', () => {
  stubLayoutApis();
  const base = '/api/attendance/';
  const late = base + 'occurrences/event/late-check-ins';
  const occurrence = {
    id: 'event',
    name: 'Gathering',
    scheduledStartAt: '2027-01-01T10:00:00Z',
    date: '2027-01-01',
  };
  const person = {
    id: 'ada',
    kind: 'registered',
    name: 'Ada',
    phoneSuffix: '1234',
    checkedIn: false,
  };
  async function setup(
    allowed = true,
    checkInStatus: string | null = 'CLOSED',
    closedAt: string | null = '2027-01-01T12:00:00Z',
  ) {
    const permissions = ['attendance.check_ins.read'];
    if (allowed) permissions.push('attendance.check_ins.record_late');
    const paramMap = convertToParamMap({ serviceId: 'event' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap }, paramMap: of(paramMap) } },
        {
          provide: AuthService,
          useValue: {
            state: () => ({
              status: AuthStateEnum.READY,
              identity: { id: 'manager', permissions },
            }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ServiceCheckIns);
    const page: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    async function load(checkIns: unknown[] = []) {
      fixture.detectChanges();
      http
        .expectOne(base + 'overview?occurrenceId=event')
        .flush({ occurrence: { ...occurrence, checkInStatus, closedAt }, history: [], checkIns });
      http.expectNone(base + 'overview');
      await fixture.whenStable();
    }
    await load();
    const trigger = page.querySelector<HTMLButtonElement>('app-late-check-in button');
    function input(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
      field.value = value;
      field.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }
    async function search(rows: unknown[]) {
      trigger!.click();
      await fixture.whenStable();
      const sheet = document.querySelector<HTMLElement>('hlm-sheet-content')!;
      expect(sheet.textContent).toContain('Gathering');
      expect(sheet.textContent).toContain('Jan 1, 2027');
      input(sheet.querySelector('input')!, 'Ada');
      await vi.waitFor(() => http.expectOne(late + '/search').flush(rows));
      await fixture.whenStable();
      return sheet;
    }
    return { fixture, page, trigger, http, load, input, search };
  }
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it.each([
    { allowed: false, status: 'CLOSED', closedAt: '2027-01-01T12:00:00Z' },
    { allowed: true, status: 'OPEN', closedAt: null },
    { allowed: true, status: 'NOT_OPEN', closedAt: null },
    { allowed: true, status: null, closedAt: null },
    { allowed: true, status: 'CLOSED', closedAt: null },
  ])(
    'hides late recording for $status with permission=$allowed and closedAt=$closedAt',
    async ({ allowed, status, closedAt }) => {
      expect((await setup(allowed, status, closedAt)).trigger).toBeNull();
    },
  );

  it.each(['registered', 'provisional', 'new'])(
    'records %s attendance once and refreshes the register',
    async (kind) => {
      const { fixture, page, http, load, input, search } = await setup();
      const sheet = await search(kind === 'new' ? [] : [{ ...person, kind }]);
      sheet.querySelector<HTMLButtonElement>('fieldset button')!.click();
      fixture.detectChanges();
      if (kind === 'new') {
        expect(sheet.querySelector<HTMLInputElement>('[formControlName=firstName]')!.value).toBe(
          'Ada',
        );
        input(sheet.querySelector<HTMLInputElement>('input[type=tel]')!, '08031234567');
      }
      const submit = sheet.querySelector<HTMLButtonElement>('hlm-sheet-footer button:last-child')!;
      input(sheet.querySelector('textarea')!, '   ');
      expect(submit.disabled).toBe(true);
      input(sheet.querySelector('textarea')!, ' Paper register ');
      submit.click();
      submit.click();
      const request = http.expectOne(late);
      expect(request.request.body).toEqual({
        reason: 'Paper register',
        ...(kind === 'new'
          ? { contact: { firstName: 'Ada', lastName: null, phoneNumber: '08031234567' } }
          : { kind, id: 'ada' }),
      });
      request.flush({ id: 'visit' });
      await Promise.resolve();
      await load([
        {
          id: 'visit',
          personId: kind === 'registered' ? 'ada' : null,
          name: 'Ada',
          recordedAt: '2027-01-02T10:00:00Z',
          recordedBy: 'Manager',
          entryType: 'LATE',
          lateReason: 'Paper register',
        },
      ]);
      expect(page.querySelector('dd')!.textContent.trim()).toBe('1');
      for (const selector of ['tbody', 'ul[role=list]']) {
        const text = page.querySelector(selector)!.textContent;
        for (const label of [
          'Manager',
          'Late entry',
          'Jan 2, 2027',
          kind === 'registered' ? 'Registered' : 'Provisional',
        ])
          expect(text).toContain(label);
      }
      page.querySelector<HTMLButtonElement>('tbody button')!.click();
      fixture.detectChanges();
      expect(page.textContent).toContain('Paper register');
    },
  );

  it.each([403, 409])('refreshes without adding a row after a %s response', async (status) => {
    const { fixture, page, http, load, input, search } = await setup();
    const sheet = await search([person]);
    sheet.querySelector<HTMLButtonElement>('fieldset button')!.click();
    fixture.detectChanges();
    input(sheet.querySelector('textarea')!, 'Paper register');
    const feedback = vi.spyOn(toast, 'error');
    sheet.querySelector<HTMLButtonElement>('hlm-sheet-footer button:last-child')!.click();
    http
      .expectOne(late)
      .flush({ message: 'Already checked in for this service.' }, { status, statusText: 'Denied' });
    await Promise.resolve();
    await load();
    expect(feedback).toHaveBeenCalledWith(
      expect.stringContaining(status === 409 ? 'Already checked in' : 'permission'),
    );
    feedback.mockRestore();
    expect(page.querySelector('dd')!.textContent.trim()).toBe('0');
  });

  it('disables duplicate results', async () => {
    const sheet = await (await setup()).search([{ ...person, checkedIn: true }]);
    expect(sheet.querySelector<HTMLButtonElement>('fieldset button')!.disabled).toBe(true);
    expect(sheet.textContent).toContain('Already checked in');
  });
});
