import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { HlmAlertDialogImports, type HlmAlertDialog } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { ReversalService, reversalError, type Action, type Reversal } from './reversal.service';

@Component({
  selector: 'app-reversal-dialog',
  imports: [HlmAlertDialogImports, HlmButtonImports, HlmTextareaImports],
  templateUrl: './reversal-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReversalDialog {
  private readonly service = inject(ReversalService);
  private readonly modal = viewChild.required<HlmAlertDialog>('modal');
  readonly changed = output<Reversal>();
  readonly stale = output<void>();
  readonly saving = signal(false);
  protected readonly labels = {
    request: 'Request correction',
    reverse: 'Remove check-in',
    approve: 'Approve correction',
    reject: 'Reject request',
  };
  protected readonly target = signal<{
    action: Action;
    id: string;
    name: string;
    service: string;
    user: string | undefined;
  } | null>(null);
  protected readonly reason = signal('');
  protected readonly error = signal('');
  protected readonly invalid = computed(() => !this.reason().trim() || this.reason().length > 1000);
  open(action: Action, id: string, name: string, service: string) {
    if (this.saving()) return;
    this.reason.set('');
    this.error.set('');
    this.target.set({ action, id, name, service, user: this.service.userId() });
    this.modal().open();
  }
  protected async submit() {
    const target = this.target();
    if (!target || this.saving() || this.invalid() || target.user !== this.service.userId()) return;
    this.saving.set(true);
    try {
      const result = await this.service.submit(target.action, target.id, this.reason().trim());
      this.modal().close();
      if (target.user === this.service.userId()) this.changed.emit(result);
    } catch (error) {
      this.error.set(reversalError(error));
    } finally {
      this.saving.set(false);
    }
  }
}
