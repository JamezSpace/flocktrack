import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { occurrenceTimeframe } from '../../../service-configuration/service-configuration.model';
import type { HistoryEntry, ServiceDetails } from '../../models/attendance-overview.model';
import { AttendanceService } from '../../services/attendance.service';

@Component({
  selector: 'app-attendance-history',
  imports: [DatePipe, RouterLink, HlmButtonImports, HlmInputImports, HlmSelectImports],
  templateUrl: './attendance-history.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceHistory {
  readonly entries = input.required<readonly HistoryEntry[]>();
  readonly current = input.required<ServiceDetails | null>();
  protected readonly calendar = inject(AttendanceService).createHistoryCalendar(this.entries);
  private readonly occurrences = computed(() => {
    const rows = this.calendar.occurrences;
    return new Map(rows.hasValue() ? rows.value().map((row) => [row.id, row]) : []);
  });
  protected readonly types = computed(() => {
    const types = this.calendar.types;
    if (!types.hasValue()) return [];
    const ids = new Set(this.entries().map((row) => this.occurrences().get(row.id)?.serviceTypeId));
    return types.value().filter((type) => ids.has(type.id));
  });
  protected readonly typeLabel = (id: string) =>
    this.types().find((type) => type.id === id)?.name ?? 'All service types';
  protected readonly type = linkedSignal({ source: this.types, computation: () => '' });
  protected readonly from = signal('');
  protected readonly until = signal('');
  protected readonly invalid = computed(() => !!this.until() && this.from() > this.until());
  protected readonly filtered = computed(() =>
    this.entries().filter(
      (row) =>
        (!this.from() || row.date >= this.from()) &&
        (!this.until() || row.date <= this.until()) &&
        (!this.type() || this.occurrences().get(row.id)?.serviceTypeId === this.type()),
    ),
  );
  protected readonly page = linkedSignal({ source: this.filtered, computation: () => 1 });
  protected readonly pageSize = 6;
  protected readonly rows = computed(() => {
    const offset = (this.page() - 1) * this.pageSize;
    return this.filtered()
      .slice(offset, offset + this.pageSize)
      .map((row) => {
        const details = this.occurrences().get(row.id);
        const current = this.current();
        const open = current?.id === row.id;
        const timeframe =
          details?.scheduledStartAt && details.scheduledEndAt
            ? occurrenceTimeframe(
                new Date(details.scheduledStartAt),
                new Date(details.scheduledEndAt),
              )
            : open && current.timeLabel
              ? 'Starts ' + current.timeLabel
              : 'Time unavailable';
        return {
          ...row,
          timeframe,
          status: details?.closedAt ? 'closed' : open ? 'open' : 'not open',
        };
      });
  });
}
