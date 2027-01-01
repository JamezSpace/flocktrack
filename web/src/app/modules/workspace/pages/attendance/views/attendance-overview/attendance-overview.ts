import { ReversalList } from '../../reversals/reversal-list';
import { ReversalService } from '../../reversals/reversal.service';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { hlmH2, hlmLarge } from '@spartan-ng/helm/typography';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HLM_CHART_THEME, HlmChartImports, hlmChartTooltip } from '@spartan-ng/helm/chart';
import { HlmButtonGroupImports } from '@spartan-ng/helm/button-group';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCalendarClock,
  lucideChartNoAxesColumn,
  lucideCheck,
  lucideRefreshCw,
  lucideSearch,
  lucideUsers,
} from '@ng-icons/lucide';
import { defineChart, lineY } from '@tanstack/charts';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { scalePoint } from '@tanstack/charts/scales/point';
import { AttendanceHistory } from '../attendance-history/attendance-history';
import { ActiveService } from '../../../../components/active-service/active-service';
import { CheckInControl } from '../../../../components/check-in-control/check-in-control';
import { AttendanceService, serviceDetails } from '../../services/attendance.service';
import { AttendanceTrendPoint } from '../../models/views/attendance-overview';

@Component({
  imports: [
    ActiveService,
    AttendanceHistory,
    ReversalList,
    CheckInControl,
    HlmAvatarImports,
    HlmBadgeImports,
    HlmButtonImports,
    HlmButtonGroupImports,
    HlmCardImports,
    HlmChartImports,
    HlmInputGroupImports,
    NgIcon,
    RouterLink,
  ],
  selector: 'app-attendance-overview',
  styleUrl: './attendance-overview.css',
  templateUrl: './attendance-overview.html',
  viewProviders: [
    provideIcons({
      lucideCalendarClock,
      lucideChartNoAxesColumn,
      lucideCheck,
      lucideRefreshCw,
      lucideSearch,
      lucideUsers,
    }),
  ],
})
export class AttendanceOverview {
  private readonly attendanceService = inject(AttendanceService);

  readonly hlmH2 = hlmH2;
  readonly hlmLarge = hlmLarge;

  protected readonly reversals = inject(ReversalService);
  protected readonly queue = this.reversals.reviewQueue(this.reversals.canReadAll);
  protected readonly views = computed(() => [
    'Overview',
    'History',
    ...(this.attendanceService.canListSessions() ? ['Services'] : []),
    ...(this.reversals.canReadAll() ? ['Corrections'] : []),
  ]);
  protected readonly selectedView = signal('Overview');
  protected readonly query = signal('');
  protected readonly selectedId = signal('');
  protected readonly serviceDetails = serviceDetails;
  protected readonly overview = this.attendanceService.createOverviewResource();
  protected readonly overviewData = computed(() =>
    this.overview.hasValue() ? this.overview.value() : undefined,
  );
  protected readonly activeService = computed(() => this.overviewData()?.activeService ?? null);
  protected readonly history = computed(() => this.overviewData()?.history.slice().reverse() ?? []);
  protected readonly recorded = computed(() =>
    (this.overviewData()?.history ?? []).filter((row) => row.checkedIn > 0),
  );
  protected readonly latest = this.attendanceService.createRegisterResource(
    () =>
      this.selectedView() !== 'Overview' || this.overview.isLoading() || this.activeService()
        ? undefined
        : this.recorded().at(-1)?.id,
    false,
  );
  protected readonly sessions = computed(() => this.overviewData()?.sessions ?? []);
  protected readonly session = computed(() => {
    const open = this.activeService();
    if (open) return this.sessions().find((item) => item.id === open.id && item.openedAt);
    const upcoming = this.sessions().filter((item) => !item.openedAt);
    return upcoming.find((item) => item.id === this.selectedId()) ?? upcoming[0];
  });
  protected readonly featured = computed(() => {
    const next = this.session();
    return this.activeService() ?? (next ? serviceDetails(next) : null);
  });
  protected readonly action = computed(() => this.attendanceService.control(this.session()));
  protected refresh() {
    this.selectedId.set('');
    this.query.set('');
    this.overview.reload();
    if (this.reversals.canReadAll()) this.queue.requests.reload();
  }
  protected readonly visibleCheckIns = computed(
    () =>
      this.activeService()
        ?.checkIns.filter((row) =>
          row.name.toLowerCase().includes(this.query().trim().toLowerCase()),
        )
        .slice(0, 5) ?? [],
  );
  serviceDateFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  protected readonly attendanceTrend = computed<readonly AttendanceTrendPoint[]>(() =>
    this.recorded().map(({ date, checkedIn }, index, rows) => {
      const label = this.serviceDateFormatter.format(new Date(date));
      const sameDay = rows.filter((row) => row.date === date);
      return {
        dateLabel:
          sameDay.length > 1 ? label + ' · ' + (index - rows.indexOf(sameDay[0]) + 1) : label,
        checkedIn,
      };
    }),
  );

  private readonly attendanceTicks = computed(() => {
    const peak = Math.max(1, ...this.recorded().map((row) => row.checkedIn));
    const step = Math.ceil(peak / 4);
    return Array.from({ length: Math.ceil(peak / step) + 1 }, (_, index) => index * step);
  });

  protected readonly attendanceTrendOptions = computed(() => ({
    ariaLabel: 'Attendance trend by service, measured in people',
    height: 232,
    initialWidth: 340,
    definition: defineChart({
      marks: [
        lineY(this.attendanceTrend(), {
          x: 'dateLabel',
          y: 'checkedIn',
          points: true,
          stroke: 'var(--secondary-accent)',
          strokeWidth: 2.5,
        }),
      ],
      scales: {
        x: { scale: () => scalePoint<string>().padding(0.25) },
        y: {
          scale: scaleLinear,
          domain: [0, this.attendanceTicks().at(-1)!],
          grid: true,
          axis: {
            label: 'People in attendance',
            ticks: { values: this.attendanceTicks(), format: String },
          },
        },
      },
      theme: { ...HLM_CHART_THEME, grid: 'var(--border)' },
      tooltip: hlmChartTooltip<AttendanceTrendPoint, string, number>({
        items: [
          { channel: 'x', label: 'Date' },
          { channel: 'y', label: 'People in attendance' },
        ],
      }),
    }),
  }));
}
