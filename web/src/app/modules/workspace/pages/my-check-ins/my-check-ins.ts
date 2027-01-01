import { toast } from '@spartan-ng/brain/sonner';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HlmBreadcrumbImports } from '@spartan-ng/helm/breadcrumb';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideHistory, lucideEllipsis } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { AttendanceService } from '../attendance/services/attendance.service';
import { ReversalService, reversalError } from '../attendance/reversals/reversal.service';
import { ReversalList } from '../attendance/reversals/reversal-list';

import type { RecordedCheckIn } from '../attendance/data/attendance-register';

const presentation = {
  CHECKED_IN: { label: 'Checked in', tone: 'bg-(--success-soft) text-(--success)' },
  PENDING: { label: 'Correction pending', tone: 'bg-(--warning-soft) text-(--warning)' },
  REVERSED: { label: 'Removed', tone: 'bg-muted text-muted-foreground' },
  REJECTED: { label: 'Request rejected', tone: 'bg-(--danger-soft) text-(--danger)' },
  DUPLICATE: { label: 'Duplicate', tone: 'bg-muted text-muted-foreground' },
};
@Component({
  selector: 'app-my-check-ins',
  imports: [
    HlmBreadcrumbImports,
    DatePipe,
    NgIcon,
    HlmButtonImports,
    HlmDropdownMenuImports,
    HlmTableImports,
    HlmSheetImports,
    HlmTextareaImports,
    ReversalList,
  ],
  viewProviders: [provideIcons({ lucideChevronLeft, lucideHistory, lucideEllipsis })],
  templateUrl: './my-check-ins.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyCheckIns {
  protected readonly api = inject(ReversalService);
  protected readonly history = signal(false);
  protected readonly presentation = presentation;
  protected readonly selected = signal<RecordedCheckIn | null>(null);
  protected readonly reason = signal('');
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  private actor?: string;
  protected readonly visits = inject(AttendanceService).createMyCheckInsResource(
    () => !this.history(),
  );
  protected readonly groups = computed(() => {
    const groups = new Map<string, RecordedCheckIn[]>();
    if (this.visits.hasValue()) {
      for (const visit of this.visits.value()) {
        const rows = groups.get(visit.occurrenceId);
        if (rows) rows.push(visit);
        else groups.set(visit.occurrenceId, [visit]);
      }
    }
    return [...groups.values()].map((rows) => ({ service: rows[0], rows }));
  });
  protected eligible(row: RecordedCheckIn) {
    return this.api.canRequest() && (row.status === 'CHECKED_IN' || row.status === 'REJECTED');
  }
  protected open(row: RecordedCheckIn, sheet: HlmSheet) {
    if (!this.eligible(row) || this.saving()) return;
    this.actor = this.api.userId();
    this.selected.set(row);
    this.error.set('');
    this.reason.set('');
    sheet.open();
  }
  protected async submit(sheet: HlmSheet) {
    const row = this.selected();
    const reason = this.reason().trim();
    if (
      !row ||
      !reason ||
      this.saving() ||
      !this.api.canRequest() ||
      this.actor !== this.api.userId()
    )
      return;
    this.saving.set(true);
    try {
      await this.api.submit('request', row.checkInId, reason);
      sheet.close();
      toast.success('Correction requested. Attendance remains valid until approved.');
      this.visits.reload();
    } catch (error) {
      this.error.set(reversalError(error));
    } finally {
      this.saving.set(false);
    }
  }
}
