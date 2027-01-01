import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../../testing/stub-layout-apis';
import { ServiceCheckIns } from '../views/service-check-ins/service-check-ins';

describe('Service register reversals', () => {
  stubLayoutApis();
  const base = '/api/attendance/';
  const visit = {
    id: 'visit',
    entryType: 'LATE',
    lateReason: 'Verified against register',
    personId: 'registered',
    name: 'Ada',
    recordedAt: '2027-01-01T11:30:00Z',
    recordedBy: 'Officer',
  };
  const occurrence = {
    id: 'one',
    date: '2027-01-01',
    scheduledStartAt: '2027-01-01T09:00:00Z',
    name: 'Gathering',
    checkInStatus: 'CLOSED',
    closedAt: '2027-01-01T11:00:00Z',
  };
  const direct = {
    id: 'audit',
    entry: { entryType: visit.entryType, lateReason: visit.lateReason, personId: visit.personId },
    initiatedAt: '2027-01-02T11:30:00Z',
    checkInId: 'visit',
    attendeeName: 'Ada',
    recordedAt: visit.recordedAt,
    recordedBy: 'officer-id',
    recordedByName: 'Officer',
    status: 'DIRECT',
    isEffective: false,
    initiatedByName: 'Manager',
    reason: 'Incorrect person',
  };
  async function register(oversight = false) {
    const paramMap = convertToParamMap({ serviceId: 'one' });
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
              identity: {
                id: 'manager',
                permissions: oversight
                  ? ['attendance.check_ins.read', 'attendance.reversals.read']
                  : [
                      'attendance.check_ins.read',
                      'attendance.reversals.direct',
                      'attendance.reversals.review',
                    ],
              },
            }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ServiceCheckIns);
    const page: HTMLElement = fixture.nativeElement;
    const http = TestBed.inject(HttpTestingController);
    const load = async (reversed = false) => {
      fixture.detectChanges();
      http
        .expectOne(base + 'overview?occurrenceId=one')
        .flush({ occurrence, history: [], checkIns: reversed ? [] : [visit] });
      http.expectOne(base + 'reversals?occurrenceId=one').flush(reversed ? [direct] : []);
      await fixture.whenStable();
    };
    return { fixture, page, load, http };
  }

  it('keeps oversight read-only in desktop and mobile registers', async () => {
    const { fixture, page, load } = await register(true);
    await load();
    page.querySelector<HTMLButtonElement>('ul[role=list] button')!.click();
    fixture.detectChanges();
    expect(page.textContent).not.toContain('Remove check-in');
    expect(page.textContent).not.toContain('Add late check-in');
    expect(page.querySelector('dd')?.textContent.trim()).toBe('1');
    for (const label of [
      'Registered',
      'Late entry',
      'Verified against register',
      'Officer',
      '12:30 PM',
      'Gathering',
    ])
      expect(page.textContent).toContain(label);
  });

  it('shows reversed visits in both layouts without counting them for leadership', async () => {
    const { fixture, page, load } = await register(true);
    await load(true);
    page.querySelector<HTMLButtonElement>('tbody button')!.click();
    fixture.detectChanges();
    expect(page.textContent).not.toContain('Remove check-in');
    expect(page.querySelector('dd')?.textContent?.trim()).toBe('0');
    for (const selector of ['tbody', 'ul[role=list]']) {
      const text = page.querySelector(selector)?.textContent;
      for (const label of [
        'Manager correction',
        'Late entry',
        'Registered',
        'Verified against register',
        'Incorrect person',
        'Manager',
      ])
        expect(text).toContain(label);
      expect(text).toContain('Officer');
    }
  });

  async function setup() {
    const { fixture, page, load, http } = await register();
    await load();
    page.querySelector<HTMLButtonElement>('tbody button')!.click();
    fixture.detectChanges();
    const reverse = [...page.querySelectorAll<HTMLButtonElement>('tbody button')].find((item) =>
      item.textContent.includes('Remove check-in'),
    )!;
    reverse.click();
    await fixture.whenStable();
    const field = document.querySelector<HTMLTextAreaElement>('hlm-alert-dialog-content textarea')!;
    field.value = 'Incorrect person';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    document.querySelector<HTMLButtonElement>('hlm-alert-dialog-footer button:last-child')!.click();
    return { fixture, page, load, request: http.expectOne(base + 'check-ins/visit/reverse') };
  }
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('keeps the active count until confirmation, then shows the reversed row without counting it', async () => {
    const { page, load, request } = await setup();
    expect(page.querySelector('dd')?.textContent?.trim()).toBe('1');
    request.flush(direct);
    await Promise.resolve();
    await load(true);
    expect(page.querySelector('dd')?.textContent?.trim()).toBe('0');
    expect(page.querySelector('tbody')?.textContent).toContain('Ada');
    expect(page.querySelector('tbody')?.textContent).toContain('Manager correction');
    expect(page.querySelector('tbody')?.textContent).toContain('Officer');
  });
  it('leaves the register intact after a conflicting decision', async () => {
    const { page, request, fixture } = await setup();
    request.flush({}, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(document.querySelector('hlm-alert-dialog-content [role=alert]')?.textContent).toContain(
      'changed',
    );
    expect(page.querySelector('dd')?.textContent?.trim()).toBe('1');
  });
});
