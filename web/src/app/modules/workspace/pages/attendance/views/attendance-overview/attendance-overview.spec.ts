import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../../../testing/stub-layout-apis';
import { AttendanceOverview } from './attendance-overview';

describe('AttendanceOverview', () => {
  stubLayoutApis();
  const endpoint = '/api/attendance/';
  const occurrence = {
    id: 'weeknight',
    name: 'Midweek Service',
    scheduledStartAt: '2030-04-10T17:30:00Z',
    date: '2030-04-10',
  };
  const history = [
    { id: 'a', name: 'Retreat', date: '2030-04-03', checkedIn: 25 },
    { ...occurrence, checkedIn: 2 },
  ];
  const checkIns = ['person', null].map((personId, i) => ({
    id: String(i),
    name: 'Attendee ' + i,
    personId,
    recordedAt: '2030-04-10T17:40:00Z',
    recordedBy: 'Operator',
  }));
  const manager = ['read', 'delegate', 'open', 'close'];
  function setup(rights: string[], extra: string[] = []) {
    const permissions = rights.map((key) => 'attendance.check_ins.' + key).concat(extra);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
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
    const fixture = TestBed.createComponent(AttendanceOverview);
    const http = TestBed.inject(HttpTestingController);
    const page: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const loadLatest = async (id: string) => {
      await vi.waitFor(() => {
        fixture.detectChanges();
        http.expectOne(endpoint + 'overview?occurrenceId=' + id).flush({
          occurrence: { ...occurrence, id },
          history,
          checkIns,
        });
      });
      await fixture.whenStable();
    };
    const render = async (open: boolean, available = true) => {
      fixture.detectChanges();
      http
        .expectOne(endpoint + 'overview')
        .flush({ occurrence: open ? occurrence : null, history, checkIns: open ? checkIns : [] });
      if (rights.includes('delegate') || rights.includes('record')) {
        http
          .expectOne(endpoint + 'sessions')
          .flush(
            available
              ? [{ ...occurrence, openedAt: open ? occurrence.scheduledStartAt : null }]
              : [],
          );
      }
      if (!open) await loadLatest(occurrence.id);
      await fixture.whenStable();
    };
    const control = () => page.querySelector<HTMLButtonElement>('app-check-in-control button');
    return { fixture, page, http, render, control, loadLatest };
  }
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('allows oversight to retry a failed queue and view an empty result', async () => {
    const { render, page, http, fixture } = setup(['read'], ['attendance.reversals.read']);
    const loaded = render(true);
    const tabs = page.querySelectorAll<HTMLButtonElement>('[aria-label="Attendance views"] button');
    tabs[tabs.length - 1].click();
    fixture.detectChanges();
    expect(page.textContent).toContain('Loading requests');
    http.expectOne(endpoint + 'reversals').flush({}, { status: 503, statusText: 'Unavailable' });
    await loaded;
    expect(page.querySelector('[role="alert"]')).toBeTruthy();
    [...page.querySelectorAll('button')].find(b => b.textContent.includes('Refresh'))!.click();
    fixture.detectChanges();
    http.expectOne(endpoint + 'reversals').flush([]);
    await fixture.whenStable();
    expect(page.textContent).toContain('No correction records yet');
  });

  it('loads pending counts on arrival and reuses the queue across tabs', async () => {
    const { render, page, http, fixture } = setup(manager, ['attendance.reversals.review']);
    http.expectOne(endpoint + 'reversals').flush([
      { id: 'a', status: 'PENDING', attendeeName: 'Ada' },
      { id: 'b', status: 'REJECTED', attendeeName: 'Ben' },
    ]);
    await render(true);
    const tabs = page.querySelectorAll<HTMLButtonElement>('[aria-label="Attendance views"] button');
    const button = tabs[tabs.length - 1];
    expect(button.textContent).toContain('Corrections');
    expect(button.querySelector('[data-slot="badge"]')?.textContent.trim()).toBe('1');
    button.click();
    fixture.detectChanges();
    http.expectNone(endpoint + 'reversals');
    expect(page.textContent).toContain('Ada');
    tabs[0].click();
    fixture.detectChanges();
    expect(button.querySelector('[data-slot="badge"]')?.textContent.trim()).toBe('1');
  });

  it('keeps the latest recorded totals and register visible when newer services are empty', async () => {
    const { page, http, loadLatest } = setup(['read']);
    http.expectOne(endpoint + 'overview').flush({
      occurrence: null,
      checkIns: [],
      history: [history[1], { ...history[0], date: '2030-04-11', checkedIn: 0 }],
    });
    await loadLatest(occurrence.id);
    expect(page.textContent).toContain('Not enough attendance history');
    expect(page.querySelector('tanstack-chart')).toBeNull();
    expect([...page.querySelectorAll('dd')].map((item) => item.textContent.trim())).toEqual([
      '2',
      '1',
      '1',
    ]);
    expect(page.querySelector('a')?.getAttribute('href')).toContain('/weeknight/check-ins');
  });

  it('shows a closed status without invented totals when no services have records', async () => {
    const { page, http, fixture } = setup(['read']);
    http.expectOne(endpoint + 'overview').flush({ occurrence: null, checkIns: [], history: [] });
    await fixture.whenStable();
    expect(page.textContent).toContain('No active check-in');
    expect(page.textContent).toContain('Not enough attendance history');
    expect(page.textContent).not.toContain('Latest recorded service');
  });

  it('uses whole people for small trend values', async () => {
    const { page, http, fixture } = setup(['read']);
    http.expectOne(endpoint + 'overview').flush({
      occurrence,
      checkIns,
      history: [{ ...history[0], checkedIn: 1 }, history[1]],
    });
    await fixture.whenStable();
    const labels = [...page.querySelectorAll('tanstack-chart svg text')].map(
      (node) => node.textContent,
    );
    expect(labels).toContain('1');
    expect(labels).not.toContain('0.5');
    expect(labels).not.toContain('1.5');
  });

  it('renders actual counts, time, chart and history for leadership without controls', async () => {
    const { page, render, control, fixture } = setup(['read']);
    expect(page.textContent).toContain('Loading attendance');
    await render(true);
    expect(page.textContent).not.toContain('Corrections');
    expect(page.textContent).toContain('Midweek Service');
    expect(page.textContent).toContain('6:30 PM');
    expect(control()).toBeNull();
    expect([...page.querySelectorAll('dd')].map((item) => item.textContent.trim())).toEqual([
      '1',
      '1',
    ]);
    expect(page.querySelector('a[hlmCardAction]')?.getAttribute('href')).toContain(
      '/weeknight/check-ins',
    );
    expect(page.querySelector('tanstack-chart svg')).toBeTruthy();
    page.querySelectorAll<HTMLButtonElement>('[aria-label="Attendance views"] button')[1].click();
    await fixture.whenStable();
    expect(page.textContent).toContain('Retreat');
  });

  it('pages recent registers and resets to the first page on inclusive date filtering', async () => {
    const { page, fixture, http, loadLatest } = setup(['read']);
    const entries = Array.from({ length: 7 }, (_, i) => ({
      id: 'event-' + i,
      name: 'Event ' + i,
      date: '2030-04-0' + (i + 1),
      checkedIn: i,
    }));
    http
      .expectOne(endpoint + 'overview')
      .flush({ occurrence: null, history: entries, checkIns: [] });
    await loadLatest('event-6');
    page.querySelectorAll<HTMLButtonElement>('[aria-label="Attendance views"] button')[1].click();
    await fixture.whenStable();
    page
      .querySelector<HTMLButtonElement>('nav[aria-label="History pages"] button:last-child')!
      .click();
    await fixture.whenStable();
    expect(page.textContent).toContain('Event 0');
    const from = page.querySelector<HTMLInputElement>('input[type=date]')!;
    from.value = '2030-04-07';
    from.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(page.textContent).toContain('Event 6');
    expect(page.textContent).not.toContain('Event 0');
    expect(page.querySelector('app-attendance-history a')?.getAttribute('href')).toContain(
      '/event-6/check-ins',
    );
  });

  it('joins historical schedules by ID and retains discontinued types and overnight times', async () => {
    const { page, fixture, http, render } = setup(
      ['read'],
      ['attendance.occurrences.read', 'attendance.service_types.read'],
    );
    await render(false);
    page.querySelectorAll<HTMLButtonElement>('[aria-label="Attendance views"] button')[1].click();
    fixture.detectChanges();
    http.expectOne(endpoint + 'occurrences?from=2030-04-03&until=2030-04-10').flush([
      {
        id: 'a',
        serviceTypeId: 'old',
        scheduledStartAt: '2030-04-03T21:00:00Z',
        scheduledEndAt: '2030-04-04T00:00:00Z',
        closedAt: '2030-04-04T00:01:00Z',
      },
    ]);
    http
      .expectOne(endpoint + 'service-types')
      .flush([{ id: 'old', name: 'Archived', isActive: false }]);
    await fixture.whenStable();
    expect(page.textContent).toContain('10:00 PM – Apr 4, 2030 1:00 AM');
    expect(page.textContent).toContain('Check-in closed');
    expect(page.querySelector('hlm-select')).toBeTruthy();
    expect(page.textContent).toContain('Midweek Service');
  });

  it('opens the upcoming service, confirms closure and reloads both resources', async () => {
    const { render, control, fixture, http, page } = setup(manager);
    await render(false);
    expect(control()?.textContent).toContain('Open check-in');
    control()!.click();
    http.expectOne({ method: 'POST', url: endpoint + 'occurrences/weeknight/open' }).flush(null);
    await vi.waitFor(() => expect(page.querySelector('app-check-in-control')).toBeNull());
    await render(true);
    control()!.click();
    await fixture.whenStable();
    const close = endpoint + 'occurrences/weeknight/close';
    http.expectNone(close);
    document.querySelector<HTMLButtonElement>('[hlmAlertDialogCancel]')!.click();
    await fixture.whenStable();
    http.expectNone(close);
    control()!.click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('[hlmAlertDialogAction]')!.click();
    http.expectOne({ method: 'POST', url: close }).flush(null);
    await vi.waitFor(() => expect(page.querySelector('app-check-in-control')).toBeNull());
    await render(false, false);
    expect(page.textContent).toContain('Check-in closed');
    expect(control()).toBeNull();
  });

  it('only projects controls for a matching delegation', async () => {
    const { control, render } = setup(['read', 'record']);
    await render(true, false);
    expect(control()).toBeNull();
  });

  it('allows a delegated operator to close their assigned occurrence', async () => {
    const { control, render } = setup(['read', 'record']);
    await render(true);
    expect(control()?.textContent).toContain('Close check-in');
  });

  it('retains attendance when session lookup fails and withholds controls', async () => {
    const { fixture, http, page, control } = setup(manager);
    http.expectOne(endpoint + 'overview').flush({ occurrence, history, checkIns });
    http.expectOne(endpoint + 'sessions').flush({}, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(page.textContent).toContain('Could not load service controls');
    expect(page.textContent).toContain(occurrence.name);
    expect(control()).toBeNull();
  });
});
