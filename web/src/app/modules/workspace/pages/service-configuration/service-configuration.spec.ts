import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { ServiceConfiguration } from './service-configuration';

describe('Service configuration', () => {
  stubLayoutApis();
  const url = '/api/attendance/';
  const types = [
    { id: 's', name: 'Sunday Service', code: 'sunday-service', isActive: true },
    { id: 'b', name: 'Bible Study', code: 'study', isActive: true },
  ];
  const schedule = {
    id: 'weekly',
    weekday: 7,
    startTime: '08:00',
    endTime: '11:00',
    effectiveFrom: '2025-01-05',
    serviceTypeId: 's',
  };
  async function setup(edit = false) {
    const permissions = [
      'attendance.service_types.read',
      'attendance.schedules.read',
      'attendance.occurrences.read',
    ];
    if (edit) permissions.push('attendance.schedules.create', 'attendance.schedules.revise');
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
    const fixture = TestBed.createComponent(ServiceConfiguration);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(url + 'service-types').flush(types);
    http.expectOne(url + 'schedules').flush([schedule]);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const click = async (label: string) => {
      [...page.querySelectorAll('button')]
        .find((btn) => btn.textContent?.trim() === label)!
        .click();
      await fixture.whenStable();
    };
    return { page, http, fixture, click };
  }
  it('shows the schedule in Lagos time and filters results without write access', async () => {
    const { page, fixture, http } = await setup();
    expect(page.querySelector('tbody')?.textContent).toContain('Sunday Service');
    expect(page.textContent).toContain('8:00 AM – 11:00 AM');
    expect(page.textContent).not.toContain('Add schedule');
    const search = page.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'Bible';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(page.textContent).toContain('No matching records');
    http.verify();
  });
  it('switches tabs and preserves unknown times on imported occurrences', async () => {
    const { page, fixture, http, click } = await setup();
    await click('Service types');
    expect(page.textContent).toContain('Bible Study');
    const switching = click('Service occurrences');
    fixture.detectChanges();
    http
      .expectOne(url + 'occurrences')
      .flush([
        {
          id: '1',
          serviceTypeId: 's',
          name: 'Sunday Service',
          origin: 'LEGACY',
          status: 'HISTORICAL',
          originalDate: '2025-01-05',
        },
      ]);
    await fixture.whenStable();
    await switching;
    expect(page.textContent).toContain('Imported');
    expect(page.textContent).toContain('Historical');
    http.verify();
  });
  it('validates the schedule and posts ISO weekday and local time', async () => {
    const { http, fixture, click } = await setup(true);
    await click('Add schedule');
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    const input = {
      weekday: '3',
      serviceTypeId: 'b',
      date: '2032-01-01',
      startTime: '18:00',
      endTime: '17:00',
    };
    fixture.componentInstance.form.patchValue(input);
    form.requestSubmit();
    http.expectNone({ url: url + 'schedules', method: 'POST' });
    fixture.componentInstance.form.patchValue({ endTime: '19:00' });
    form.requestSubmit();
    const request = http.expectOne({ url: url + 'schedules', method: 'POST' });
    expect(request.request.body).toEqual({
      weekday: 3,
      serviceTypeId: 'b',
      effectiveFrom: input.date,
      startTime: '18:00',
      endTime: '19:00',
    });
    request.flush({});
    await Promise.resolve();
    fixture.detectChanges();
    http.expectOne(url + 'schedules').flush([schedule]);
    await fixture.whenStable();
    http.verify();
  });
});
