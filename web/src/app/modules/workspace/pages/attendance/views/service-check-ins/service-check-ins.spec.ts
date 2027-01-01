import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../../../../../../platform/identity/services/auth/auth.service';
import { resource } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, type ParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { stubLayoutApis } from '../../../../testing/stub-layout-apis';
import {
  type AttendanceCheckIn,
  type AttendanceServiceRegister,
} from '../../data/attendance-register';
import { activeAttendanceService } from '../../../../testing/attendance.fixture';
import { AttendanceService } from '../../services/attendance.service';
import { ServiceCheckIns } from './service-check-ins';

describe('ServiceCheckIns', () => {
  stubLayoutApis();

  let component: ServiceCheckIns;
  let fixture: ComponentFixture<ServiceCheckIns>;
  let nativeElement: HTMLElement;
  let routeParams: BehaviorSubject<ParamMap>;
  let responses: Map<
    string,
    (abortSignal: AbortSignal) => Promise<AttendanceServiceRegister | null>
  >;

  const serviceParamMap = convertToParamMap({ serviceId: activeAttendanceService.id });
  const olderCheckIn: AttendanceCheckIn = {
    id: 'grace-okafor',
    entryType: 'LATE',
    lateReason: 'Confirmed from paper register',
    name: 'Grace Okafor',
    initials: 'GO',
    classification: 'Registered',
    recordedAt: '2026-11-30T09:00:00+01:00',
    dateLabel: 'Nov 30, 2026',
    timeLabel: '9:00 AM',
    recordedBy: 'Admin',
  };
  const register: AttendanceServiceRegister = {
    ...activeAttendanceService,
    checkIns: [
      ...activeAttendanceService.checkIns.map((row) => ({ ...row, entryType: 'REGULAR' as const })),
      olderCheckIn,
    ],
  };

  const dataRows = () =>
    Array.from(nativeElement.querySelectorAll<HTMLTableRowElement>('table tbody tr')).filter(
      (row) => row.querySelector('button[aria-label^="Inspect check-in for"]'),
    );

  const chooseOption = async (triggerSelector: string, optionLabel: string) => {
    const trigger = nativeElement.querySelector<HTMLButtonElement>(triggerSelector);
    expect(trigger).not.toBeNull();

    trigger!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const option = Array.from(
      document.body.querySelectorAll<HTMLElement>('hlm-select-item[role="option"]'),
    ).find((item) => item.textContent?.trim() === optionLabel);
    expect(option).toBeDefined();

    option!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    routeParams = new BehaviorSubject(serviceParamMap);
    responses = new Map([[register.id, async () => register]]);

    await TestBed.configureTestingModule({
      imports: [ServiceCheckIns],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { state: () => ({}) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: serviceParamMap },
            paramMap: routeParams,
          },
        },
        {
          provide: AttendanceService,
          useValue: {
            createRegisterResource: (serviceId: () => string | undefined) =>
              resource({
                params: serviceId,
                loader: async ({ params, abortSignal }) =>
                  responses.get(params)?.(abortSignal) ?? null,
              }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ServiceCheckIns);
    component = fixture.componentInstance;
    nativeElement = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('should create with the check-in controls and the first page of records visible', () => {
    expect(component).toBeTruthy();

    const breadcrumb = nativeElement.querySelector('nav[hlmBreadcrumb]');
    expect(breadcrumb?.querySelector('a[hlmBreadcrumbLink]')?.getAttribute('href')).toBe(
      '/workspace/attendance',
    );
    expect(breadcrumb?.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
      'Check-ins',
    );

    const searchInput = nativeElement.querySelector<HTMLInputElement>('input[type="search"]');
    const accessibleName =
      searchInput?.getAttribute('aria-label') ?? searchInput?.labels?.[0]?.textContent?.trim();
    const classification = nativeElement.querySelector<HTMLButtonElement>(
      'button#check-in-classification[role="combobox"]',
    );
    const sort = nativeElement.querySelector<HTMLButtonElement>(
      'button#check-in-sort[role="combobox"]',
    );

    expect(accessibleName).toBe('Search by attendee name');
    expect(
      nativeElement.querySelector('label[for="check-in-classification"]')?.textContent,
    ).toContain('Classification');
    expect(classification?.textContent?.trim()).toContain('All classifications');
    expect(nativeElement.querySelector('label[for="check-in-sort"]')?.textContent).toContain(
      'Sort by check-in time',
    );
    expect(sort?.textContent?.trim()).toContain('Newest first');

    const rows = dataRows();
    expect(
      Array.from(
        nativeElement.querySelectorAll('table[hlmTable] thead[hlmTHead] th[hlmTh]'),
        (cell) => cell.textContent?.trim(),
      ),
    ).toEqual(['Attendee', 'Recorded at', 'Recorded by', 'Record type', 'Details']);
    expect(nativeElement.querySelectorAll('dl[aria-label="Attendance summary"] dd')).toHaveLength(
      3,
    );
    expect(rows.length).toBeGreaterThan(1);
    expect(rows[0].textContent).toContain('Oluwaseun Adeyemi');
    expect(rows[rows.length - 1].textContent).toContain('Daniel Tunde');
  });

  it('loads each route service and ignores responses from an abandoned request', async () => {
    let requestSignal: AbortSignal | undefined;
    let resolvePending!: (value: AttendanceServiceRegister | null) => void;
    const pending = new Promise<AttendanceServiceRegister | null>((resolve) => {
      resolvePending = resolve;
    });
    responses.set('pending-service', (abortSignal) => {
      requestSignal = abortSignal;
      return pending;
    });
    routeParams.next(convertToParamMap({ serviceId: 'pending-service' }));
    fixture.detectChanges();

    expect(nativeElement.textContent).toContain('Loading check-in records');
    expect(requestSignal?.aborted).toBe(false);
    expect(dataRows()).toHaveLength(0);

    routeParams.next(convertToParamMap({ serviceId: 'missing-service' }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(requestSignal?.aborted).toBe(true);
    resolvePending(register);
    await pending;
    await fixture.whenStable();
    fixture.detectChanges();

    expect(nativeElement.textContent).toContain('Service not found');
    expect(dataRows()).toHaveLength(0);

    routeParams.next(serviceParamMap);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dataRows()).toHaveLength(5);
  });

  it('offers a retry when loading check-in records fails', async () => {
    const serviceId = 'failed-service';
    responses.set(serviceId, async () => {
      throw new Error('Request failed');
    });
    routeParams.next(convertToParamMap({ serviceId }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Unable to load check-in records',
    );
    expect(nativeElement.textContent).not.toContain('Service not found');

    responses.set(serviceId, async () => ({ ...register, id: serviceId }));
    const retry = Array.from(nativeElement.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Try again',
    );
    retry!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dataRows()).toHaveLength(5);
  });

  it('filters check-ins by member name and handles no matches', () => {
    const searchInput = nativeElement.querySelector<HTMLInputElement>('input[type="search"]');
    expect(searchInput).not.toBeNull();

    searchInput!.value = 'Daniel';
    searchInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(nativeElement.querySelector('nav[aria-label="Check-in pages"]')).toBeNull();
    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0].textContent).toContain('Daniel Tunde');

    searchInput!.value = 'Not a real member';
    searchInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(dataRows()).toHaveLength(0);
  });

  it('filters check-ins by classification', async () => {
    await chooseOption('button#check-in-classification[role="combobox"]', 'Provisional');

    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0].textContent).toContain('Aisha Ibrahim');
  });

  it('filters entry type independently of classification and resets pagination', async () => {
    const type = 'button#check-in-entry-type';
    await chooseOption(type, 'Late entries');
    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0].textContent).toContain('Grace Okafor');
    expect(nativeElement.querySelector('nav[aria-label="Check-in pages"]')).toBeNull();
    await chooseOption('button#check-in-classification', 'Provisional');
    expect(dataRows()).toHaveLength(0);
    await chooseOption(type, 'Regular entries');
    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0].textContent).toContain('Aisha Ibrahim');
    await chooseOption(type, 'All entries');
    expect(dataRows()).toHaveLength(1);
  });

  it('sorts records by check-in time', async () => {
    await chooseOption('button#check-in-sort[role="combobox"]', 'Oldest first');

    expect(dataRows()[0].textContent).toContain('Grace Okafor');
    expect(dataRows().at(-1)?.textContent).toContain('Blessing Eze');
  });

  it('paginates records and disables navigation at each boundary', async () => {
    const pagination = nativeElement.querySelector<HTMLElement>(
      'nav[hlmPagination][aria-label="Check-in pages"]',
    );
    const pageOne = pagination?.querySelector<HTMLButtonElement>('button[aria-label="Page 1"]');
    const pageTwo = pagination?.querySelector<HTMLButtonElement>('button[aria-label="Page 2"]');
    let previous = pagination?.querySelector<HTMLButtonElement>(
      'button[aria-label="Go to previous page"]',
    );
    let next = pagination?.querySelector<HTMLButtonElement>('button[aria-label="Go to next page"]');

    expect(pagination).not.toBeNull();
    expect(pageOne?.getAttribute('aria-current')).toBe('page');
    expect(pageTwo?.getAttribute('aria-current')).toBeNull();
    expect(previous?.disabled).toBe(true);
    expect(next?.disabled).toBe(false);
    expect(dataRows()).toHaveLength(5);

    next!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(
      pagination?.querySelector('button[aria-label="Page 2"][aria-current="page"]'),
    ).not.toBeNull();
    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0].textContent).toContain('Grace Okafor');

    previous = pagination?.querySelector<HTMLButtonElement>(
      'button[aria-label="Go to previous page"]',
    );
    next = pagination?.querySelector<HTMLButtonElement>('button[aria-label="Go to next page"]');
    expect(previous?.disabled).toBe(false);
    expect(next?.disabled).toBe(true);

    previous!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(
      pagination?.querySelector('button[aria-label="Page 1"][aria-current="page"]'),
    ).not.toBeNull();
    expect(dataRows()[0].textContent).toContain('Oluwaseun Adeyemi');
    expect(
      pagination?.querySelector<HTMLButtonElement>('button[aria-label="Go to previous page"]')
        ?.disabled,
    ).toBe(true);
  });

  it('resets to the first page when a filter changes', async () => {
    const pagination = nativeElement.querySelector<HTMLElement>(
      'nav[hlmPagination][aria-label="Check-in pages"]',
    );
    const pageTwo = pagination?.querySelector<HTMLButtonElement>('button[aria-label="Page 2"]');
    expect(pageTwo).not.toBeNull();

    pageTwo!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dataRows()[0].textContent).toContain('Grace Okafor');

    const searchInput = nativeElement.querySelector<HTMLInputElement>('input[type="search"]');
    searchInput!.value = 'Daniel';
    searchInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(nativeElement.querySelector('nav[aria-label="Check-in pages"]')).toBeNull();
    expect(nativeElement.querySelector('footer')?.textContent).toContain('1 check-in');
    expect(dataRows()).toHaveLength(1);
    expect(dataRows()[0].textContent).toContain('Daniel Tunde');
  });

  it('expands a check-in to show its inspection details', () => {
    const inspectButton = nativeElement.querySelector<HTMLButtonElement>(
      'table button[aria-label="Inspect check-in for Aisha Ibrahim"]',
    );
    expect(inspectButton).not.toBeNull();
    expect(inspectButton!.getAttribute('aria-expanded')).toBe('false');

    inspectButton!.click();
    fixture.detectChanges();

    const detailsId = inspectButton!.getAttribute('aria-controls');
    const details = Array.from(nativeElement.querySelectorAll<HTMLElement>('[id]')).find(
      (element) => element.id === detailsId,
    );

    expect(inspectButton!.getAttribute('aria-expanded')).toBe('true');
    expect(details?.textContent).toContain('Recorded by');
    expect(details?.textContent).toContain('Admin');
  });
});
