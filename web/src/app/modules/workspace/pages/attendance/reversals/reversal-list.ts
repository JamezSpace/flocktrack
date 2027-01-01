import { toast } from '@spartan-ng/brain/sonner';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideHistory, lucideInfo, lucideRotateCw } from '@ng-icons/lucide';
import { HlmBadgeImports } from '@spartan-ng/helm/badge';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { HlmButtonGroupImports } from '@spartan-ng/helm/button-group';
import type { HistoryEntry } from '../models/attendance-overview.model';
import { ReversalService, reversalError, type Reversal } from './reversal.service';

@Component({
  selector: 'app-reversal-list',
  imports: [
    HlmBadgeImports,
    HlmButtonImports,
    HlmCardImports,
    NgIcon,
    DatePipe,
    HlmSheetImports,
    HlmTableImports,
    HlmTextareaImports,
    HlmButtonGroupImports,
  ],
  viewProviders: [provideIcons({ lucideHistory, lucideInfo, lucideRotateCw })],
  templateUrl: './reversal-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReversalList {
  readonly operator = input(false);
  readonly changed = output<void>();
  protected readonly api = inject(ReversalService);
  protected readonly tones = {
    PENDING: 'bg-(--warning-soft) text-(--warning)',
    APPROVED: 'bg-(--success-soft) text-(--success)',
    REJECTED: 'bg-(--danger-soft) text-(--danger)',
    DIRECT: 'bg-(--secondary-soft) text-(--secondary-accent)',
  };
  protected readonly oversight = computed(
    () => !this.operator() && this.api.canReadAll() && !this.api.canReview(),
  );
  protected readonly filters = ['All records', 'Pending', 'Removed', 'Rejected'] as const;
  protected readonly filter = signal<(typeof this.filters)[number]>('All records');
  protected readonly history = signal(false);
  readonly queue = input<ReturnType<ReversalService['reviewQueue']>>();
  private readonly localQueue = this.api.reviewQueue(
    () => !this.queue() && (this.operator() ? this.api.canRequest() : this.api.canReadAll()),
  );
  protected get requests() {
    return (this.queue() ?? this.localQueue).requests;
  }
  protected readonly errorMessage = reversalError;
  protected readonly visible = computed(() => {
    const rows = this.requests.hasValue() ? this.requests.value() : [];
    if (this.operator())
      return rows.filter((row) => row.initiatedBy === this.api.userId() && row.status !== 'DIRECT');

    if (!this.oversight())
      return rows.filter((row) =>
        this.history() ? row.status !== 'PENDING' : row.status === 'PENDING',
      );

    switch (this.filter()) {
      case 'Pending':
        return rows.filter((row) => row.status === 'PENDING');
      case 'Removed':
        return rows.filter((row) => row.status === 'APPROVED' || row.status === 'DIRECT');
      case 'Rejected':
        return rows.filter((row) => row.status === 'REJECTED');
      case 'All records':
        return rows;
    }
  });
  readonly occurrences = input<readonly HistoryEntry[]>([]);
  protected readonly pendingCount = computed(() =>
    (this.queue() ?? this.localQueue).pendingCount(),
  );
  protected readonly selected = signal<Reversal | null>(null);
  protected readonly reason = signal('');
  protected readonly saving = signal<'approve' | 'reject' | null>(null);
  protected readonly error = signal('');
  private actor?: string;

  protected serviceDate(row: Reversal) {
    return this.occurrences().find((item) => item.id === row.occurrenceId)?.date;
  }

  protected review(row: Reversal, sheet: HlmSheet) {
    if (!this.api.canReadAll() || this.operator() || this.saving()) return;
    this.actor = this.api.userId();
    this.selected.set(row);
    this.reason.set('');
    this.error.set('');
    sheet.open();
  }

  protected async decide(action: 'approve' | 'reject', sheet: HlmSheet) {
    const row = this.selected();
    const reason = this.reason().trim();
    if (
      !row ||
      !reason ||
      this.saving() ||
      this.operator() ||
      this.error() ||
      this.actor !== this.api.userId() ||
      !this.api.canDecide(row) ||
      (action === 'approve' && !row.isEffective)
    )
      return;
    this.saving.set(action);
    try {
      await this.api.submit(action, row.id, reason);
      sheet.close();
      if (!this.queue()) this.requests.reload();
      toast.success(action === 'approve' ? 'Correction approved.' : 'Request rejected.');
      this.changed.emit();
    } catch (error) {
      this.error.set(reversalError(error));
    } finally {
      this.saving.set(null);
    }
  }
}
