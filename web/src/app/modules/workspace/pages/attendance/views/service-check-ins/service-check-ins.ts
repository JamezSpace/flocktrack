import { toast } from '@spartan-ng/brain/sonner';
import { ReversalService, reversalError, type Reversal } from '../../reversals/reversal.service';
import { LateCheckIn } from '../../late-check-in/late-check-in';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { ReversalDialog } from '../../reversals/reversal-dialog';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowLeft,
  lucideCalendar,
  lucideChevronLeft,
  lucideChevronRight,
  lucideEllipsis,
  lucideSearch,
} from '@ng-icons/lucide';
import { HlmAvatarImports } from '@spartan-ng/helm/avatar';
import { HlmBreadcrumbImports } from '@spartan-ng/helm/breadcrumb';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmInputGroupImports } from '@spartan-ng/helm/input-group';
import { createPageArray, HlmPaginationImports } from '@spartan-ng/helm/pagination';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { hlmH2 } from '@spartan-ng/helm/typography';
import {
  AttendanceService,
  memberInitials,
  dateFormat,
  clock,
} from '../../services/attendance.service';

@Component({
  selector: 'app-service-check-ins',
  imports: [
    HlmAvatarImports,
    ReversalDialog,
    LateCheckIn,
    HlmBadgeImports,
    HlmBreadcrumbImports,
    HlmButtonImports,
    HlmCardImports,
    HlmInputGroupImports,
    HlmSelectImports,
    HlmTableImports,
    HlmPaginationImports,
    NgIcon,
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
  ],
  templateUrl: './service-check-ins.html',
  styleUrl: './service-check-ins.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  viewProviders: [
    provideIcons({
      lucideArrowLeft,
      lucideCalendar,
      lucideChevronLeft,
      lucideChevronRight,
      lucideEllipsis,
      lucideSearch,
    }),
  ],
})
export class ServiceCheckIns {
  private readonly route = inject(ActivatedRoute);
  private readonly attendanceService = inject(AttendanceService);
  private readonly routeParams = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly serviceId = computed(() => this.routeParams().get('serviceId') ?? undefined);

  readonly hlmH2 = hlmH2;
  readonly PAGE_SIZE = 5;

  protected readonly canRecordLate = computed(
    () => this.service()?.closed && this.attendanceService.canRecordLate(),
  );

  protected recordedLate() {
    this.searchQuery.set('');
    this.classification.set('all');
    this.entryType.set('all');
    this.sortOrder.set('newest');
    this.refreshRegister();
  }

  protected readonly register = this.attendanceService.createRegisterResource(this.serviceId);
  protected readonly service = computed(() =>
    this.register.hasValue() ? this.register.value() : null,
  );

  protected readonly classificationOptions = [
    { value: 'all', label: 'All classifications' },
    { value: 'Registered', label: 'Registered' },
    { value: 'Provisional', label: 'Provisional' },
  ];
  protected readonly entryTypeOptions = [
    { value: 'all', label: 'All entries' },
    { value: 'REGULAR', label: 'Regular entries' },
    { value: 'LATE', label: 'Late entries' },
  ];
  protected readonly entryTypeLabel = (value: string) =>
    this.entryTypeOptions.find((option) => option.value === value)?.label ?? '';
  protected readonly entryType = signal('all');
  protected readonly sortOrderOptions = [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
  ];
  protected readonly classificationLabel = (value: string) =>
    this.classificationOptions.find((option) => option.value === value)?.label ?? '';
  protected readonly sortOrderLabel = (value: string) =>
    this.sortOrderOptions.find((option) => option.value === value)?.label ?? '';

  protected readonly searchQuery = signal('');
  protected readonly classification = signal('all');
  protected readonly sortOrder = signal('newest');
  protected readonly inspectedId = linkedSignal({
    source: this.serviceId,
    computation: (): string | null => null,
  });
  protected readonly hasFilters = computed(
    () =>
      Boolean(this.searchQuery().trim()) ||
      this.classification() !== 'all' ||
      this.entryType() !== 'all',
  );

  protected readonly reversals = inject(ReversalService);
  protected readonly audit = this.reversals.history(this.reversals.canReadAll, this.serviceId);
  protected readonly errorMessage = reversalError;
  protected readonly latest = computed(() => {
    const byVisit = new Map<string, Reversal>();
    if (this.audit.hasValue()) {
      for (const row of this.audit.value())
        if (!byVisit.has(row.checkInId)) byVisit.set(row.checkInId, row);
    }
    return byVisit;
  });

  protected refreshRegister(result?: Reversal) {
    this.inspectedId.set(null);
    if (result) toast.success('Check-in reversed.');
    this.register.reload();
    this.audit.reload();
  }

  protected readonly registerRows = computed(() => {
    const live = this.service()?.checkIns ?? [];
    const reversed = [...this.latest().values()].filter(
      (row) => row.status === 'DIRECT' || row.status === 'APPROVED',
    );
    const excluded = new Set(reversed.map((row) => row.checkInId));
    return [
      ...live.filter((row) => !excluded.has(row.id)),
      ...reversed.map((row) => ({
        id: row.checkInId,
        name: row.attendeeName,
        initials: memberInitials(row.attendeeName),
        recordedAt: row.recordedAt,
        recordedBy: row.recordedByName,
        dateLabel: dateFormat.format(new Date(row.recordedAt)),
        timeLabel: clock.format(new Date(row.recordedAt)),
        classification: row.entry ? (row.entry.personId ? 'Registered' : 'Provisional') : null,
        entryType: row.entry?.entryType,
        lateReason: row.entry?.lateReason,
        reversed: true,
      })),
    ];
  });
  protected readonly records = computed(() => {
    const query = this.searchQuery().trim().toLowerCase().replace(/\s+/g, ' ');
    const classification = this.classification();
    const entryType = this.entryType();
    const direction = this.sortOrder() === 'oldest' ? 1 : -1;

    return this.registerRows()
      .filter(
        (record) =>
          record.name.toLowerCase().includes(query) &&
          (entryType === 'all' || record.entryType === entryType) &&
          (classification === 'all' || record.classification === classification),
      )
      .sort(
        (first, second) =>
          direction * (Date.parse(first.recordedAt) - Date.parse(second.recordedAt)),
      );
  });

  protected readonly currentPage = linkedSignal({ source: this.records, computation: () => 1 });
  protected readonly pageCount = computed(() => Math.ceil(this.records().length / this.PAGE_SIZE));
  protected readonly pageLinks = computed(() =>
    createPageArray(this.currentPage(), this.PAGE_SIZE, this.records().length, 5),
  );
  protected readonly pageOffset = computed(() => (this.currentPage() - 1) * this.PAGE_SIZE);
  protected readonly pageRecords = computed(() =>
    this.records().slice(this.pageOffset(), this.pageOffset() + this.PAGE_SIZE),
  );

  protected goToPage(page: number): void {
    if (page < 1 || page > this.pageCount() || page === this.currentPage()) return;

    this.currentPage.set(page);
    this.inspectedId.set(null);
  }

  protected toggleDetails(id: string): void {
    this.inspectedId.update((current) => (current === id ? null : id));
  }

  protected clearFilters(): void {
    this.searchQuery.set('');
    this.classification.set('all');
    this.entryType.set('all');
  }
}
