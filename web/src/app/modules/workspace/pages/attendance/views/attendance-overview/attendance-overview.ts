import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { hlmH2, hlmLarge } from '@spartan-ng/helm/typography';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HLM_CHART_THEME, HlmChartImports, hlmChartTooltip } from '@spartan-ng/helm/chart';
import { HlmButtonGroupImports } from '@spartan-ng/helm/button-group';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucideSearch } from '@ng-icons/lucide';
import { defineChart, lineY } from '@tanstack/charts';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { scalePoint } from '@tanstack/charts/scales/point';
import { ActiveService } from '../../../../components/active-service/active-service';
import { SegmentedProgress } from '../../../../components/segmented-progress/segmented-progress';
import { AttendanceService } from '../../services/attendance.service';
import { AttendanceTrendPoint } from '../../models/views/attendance-overview';


@Component({
  imports: [
    ActiveService,
    HlmAvatarImports,
    HlmButtonImports,
    HlmButtonGroupImports,
    HlmCardImports,
    HlmChartImports,
    HlmInputGroupImports,
    NgIcon,
    RouterLink,
    SegmentedProgress,
  ],
  selector: 'app-attendance-overview',
  styleUrl: './attendance-overview.css',
  templateUrl: './attendance-overview.html',
  viewProviders: [provideIcons({ lucideCheck, lucideSearch })],
})
export class AttendanceOverview {
  private readonly attendanceService = inject(AttendanceService);

  readonly hlmH2 = hlmH2;
  readonly hlmLarge = hlmLarge;

  protected readonly views = ['This Sunday', 'History', 'Services'] as const;
  protected readonly selectedView = signal<(typeof this.views)[number]>('This Sunday');

  protected readonly overview = this.attendanceService.createOverviewResource();
  protected readonly overviewData = computed(() =>
    this.overview.hasValue() ? this.overview.value() : undefined,
  );
  protected readonly activeService = computed(() => this.overviewData()?.activeService ?? null);
  protected readonly provisionalCount = computed(() => this.activeService()?.checkIns.filter(row => row.classification === 'Provisional').length ?? 0);
  protected readonly visibleCheckIns = computed(() => this.activeService()?.checkIns.slice(0, 5) ?? []);
  protected readonly attendancePercentage = computed(() => {
    const service = this.activeService();
    return service && service.expected > 0
      ? Math.round((service.checkedIn / service.expected) * 100)
      : 0;
  });

  serviceDateFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  protected readonly attendanceTrend = computed<readonly AttendanceTrendPoint[]>(() =>
    (this.overviewData()?.history ?? []).map(({ date, checkedIn }) => ({
      dateLabel: this.serviceDateFormatter.format(new Date(date)),
      checkedIn,
    })),
  );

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
          nice: true,
          grid: true,
          axis: { label: 'People in attendanceService', ticks: { count: 4 } },
        },
      },
      theme: { ...HLM_CHART_THEME, grid: 'var(--border)' },
      tooltip: hlmChartTooltip<AttendanceTrendPoint, string, number>({
        items: [
          { channel: 'x', label: ' date' },
          { channel: 'y', label: 'People in attendanceService' },
        ],
      }),
    }),
  }));
}
