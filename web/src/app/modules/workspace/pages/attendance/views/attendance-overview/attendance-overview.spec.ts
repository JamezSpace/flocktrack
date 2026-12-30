import { provideHttpClient } from '@angular/common/http';
import { resource } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { stubLayoutApis } from '../../../../testing/stub-layout-apis';
import type { AttendanceOverviewData } from '../../models/attendance-overview.model';
import { AttendanceService, previewAttendance } from '../../services/attendance.service';
import { AttendanceOverview } from './attendance-overview';

stubLayoutApis();

describe('AttendanceOverview', () => {
  let component: AttendanceOverview;
  let fixture: ComponentFixture<AttendanceOverview>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceOverview],
      providers: [{provide:previewAttendance,useValue:true}, provideRouter([]), provideHttpClient()],
    }).compileComponents();

    fixture = TestBed.createComponent(AttendanceOverview);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('selects This Sunday by default and presses only the chosen view', () => {
    const page = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(page.querySelectorAll<HTMLButtonElement>('[aria-label="Attendance views"] button'));
    const selected = () => buttons.filter(button => button.matches('[aria-pressed="true"]'))
      .map(button => button.textContent?.trim());

    expect(selected()).toEqual(['This Sunday']);
    for (const label of ['History', 'Services', 'This Sunday']) {
      buttons.find(button => button.textContent?.trim() === label)!.click();
      fixture.detectChanges();
      expect(selected()).toEqual([label]);
    }
  });

  it('shows the service and projects its End Service action', () => {
    const page = fixture.nativeElement as HTMLElement;
    const card = page.querySelector('app-active-service');

    expect(card?.textContent).toContain('Sunday Service');
    expect(card?.querySelector('button')?.textContent?.trim()).toBe('End Service');
  });

  it('renders an accessible attendance trend chart', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    const title = page.querySelector<HTMLElement>('#attendance-trend-title');
    const region = title?.closest<HTMLElement>('[role="region"]');
    const chart = region?.querySelector<HTMLElement>('tanstack-chart[hlmChart]');
    const svg = chart?.querySelector<SVGSVGElement>('svg');

    expect(title).not.toBeNull();
    expect(region?.getAttribute('aria-labelledby')).toBe('attendance-trend-title');
    expect(chart).not.toBeNull();
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-label') ?? chart?.getAttribute('aria-label')).toBe(
      'Attendance trend by service, measured in people',
    );

    const numericYTicks = Array.from(
      svg?.querySelectorAll<SVGTextElement>('text[data-ts-key*="-tick-label:"]') ?? [],
    )
      .map((tick) => tick.textContent?.trim() ?? '')
      .filter((label) => /^\d[\d,]*(?:\.\d+)?$/.test(label));

    expect(numericYTicks.length).toBeGreaterThan(1);
  });
});

describe('AttendanceOverview data dependency', () => {
  it('shows loading feedback before rendering live service data', async () => {
    let resolveOverview!: (overview: AttendanceOverviewData) => void;
    const pendingOverview = new Promise<AttendanceOverviewData>((resolve) => {
      resolveOverview = resolve;
    });
    const attendanceService = {
      createOverviewResource: vi.fn(() => resource({ loader: () => pendingOverview })),
    };
    const liveOverview: AttendanceOverviewData = {
      activeService: {
        id: 'midweek-service',
        name: 'Midweek Service',
        date: '2026-12-10',
        dateLabel: 'Dec 10, 2026',
        time: '18:30',
        timeLabel: '6:30 PM',
        checkedIn: 87,
        expected: 100,
        checkIns: [],
      },
      history: [{ date: '2026-12-03', checkedIn: 79 }],
      isSample: false,
    };

    await TestBed.configureTestingModule({
      imports: [AttendanceOverview],
      providers: [provideRouter([])],
    })
      .overrideProvider(AttendanceService, { useValue: attendanceService })
      .compileComponents();

    const fixture = TestBed.createComponent(AttendanceOverview);
    const page = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    expect(attendanceService.createOverviewResource).toHaveBeenCalledTimes(1);
    expect(page.textContent).toContain('Loading attendance…');

    resolveOverview(liveOverview);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('app-active-service')?.textContent).toContain('Midweek Service');
    expect(page.textContent).not.toContain('Sunday Service');
    expect(page.textContent).not.toContain('Loading attendance…');
    expect(page.textContent).not.toContain('Sample data');
    const summary = page.querySelector('[aria-labelledby="service-attendance-title"]')!;
    expect(summary.textContent).toContain('Total present');
    expect(Array.from(summary.querySelectorAll('dd'), count => count.textContent.trim())).toEqual(['87', '0']);
    expect(summary.querySelector('button[aria-label="Refresh counts"]')).toBeTruthy();
    expect(summary.querySelector('app-segmented-progress')).toBeNull();
  });
});
