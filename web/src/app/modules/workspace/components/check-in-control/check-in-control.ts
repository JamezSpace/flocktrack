import { toast } from '@spartan-ng/brain/sonner';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmAlertDialogImports, type HlmAlertDialog } from '@spartan-ng/helm/alert-dialog';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { AttendanceService } from '../../pages/attendance/services/attendance.service';
import type { ServiceDetails } from '../../pages/attendance/models/attendance-overview.model';

@Component({
  selector: 'app-check-in-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HlmButtonImports, HlmAlertDialogImports, HlmSpinnerImports],
  templateUrl: './check-in-control.html',
})
export class CheckInControl {
  private readonly attendance = inject(AttendanceService);
  readonly service = input.required<ServiceDetails>();
  readonly action = input.required<'open' | 'close'>();
  readonly disabled = input(false);
  readonly overlay = input(false);
  readonly changed = output<void>();
  readonly saving = signal(false);

  private confirmingId = '';

  confirm(dialog: HlmAlertDialog) {
    this.confirmingId = this.service().id;
    dialog.open();
  }

  async submit(dialog?: HlmAlertDialog) {
    if (dialog && (this.action() !== 'close' || this.confirmingId !== this.service().id)) {
      dialog.close();
      return;
    }
    if (this.saving() || this.disabled() || (this.action() === 'close' && !dialog)) return;
    const action = this.action();
    const service = this.service();
    this.saving.set(true);
    try {
      await this.attendance.transition(service.id, action);
      toast.success(
        'Check-in ' + (action === 'open' ? 'opened' : 'closed') + ' for ' + service.name + '.',
      );
    } catch {
      toast.error(
        'Could not ' + action + ' check-in. Check the latest service status and your permissions.',
      );
    } finally {
      dialog?.close();
      this.saving.set(false);
      this.changed.emit();
    }
  }
}
