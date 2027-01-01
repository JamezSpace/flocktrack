import { toast } from '@spartan-ng/brain/sonner';
import { DatePipe } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRefreshCw, lucideUsers } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { AttendanceSummary } from '../../components/attendance-summary/attendance-summary';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmAlertDialogImports, type HlmAlertDialog } from '@spartan-ng/helm/alert-dialog';
import { ApiClient } from '../../../../core/api/api-client';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { RegisterPerson } from '../people/components/register-person/register-person';

interface Task {
  id: string;
  firstName: string | null;
  lastName: string | null;
  phoneNumber: string;
  firstSeen: string;
  visits: number;
  priority: 'HIGH';
  personId: string | null;
  personName: string | null;
}

@Component({
  selector: 'app-follow-up',
  imports: [
    DatePipe,
    NgIcon,
    HlmCardImports,
    HlmTableImports,
    AttendanceSummary,
    HlmButtonImports,
    HlmAlertDialogImports,
    RegisterPerson,
  ],
  viewProviders: [provideIcons({ lucideRefreshCw, lucideUsers })],
  styleUrl: './follow-up.css',
  templateUrl: './follow-up.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FollowUp {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthService);
  readonly permissions = computed(() => {
    const state = this.auth.state();
    return state.status === AuthStateEnum.READY ? state.identity.permissions : [];
  });
  readonly canResolve = computed(() =>
    this.permissions().includes('attendance.check_ins.reconcile'),
  );
  readonly tasks = this.api.getResource<Task[]>(() =>
    this.canResolve() ? { url: '/api/attendance/registration-tasks' } : undefined,
  );
  readonly canRegister = computed(() => this.permissions().includes('people.persons.register'));
  readonly selected = signal<Task | null>(null);
  registrationSaved() {
    toast.success('Registration saved. Review the match to link attendance.');
    this.tasks.reload();
  }

  readonly saving = signal(false);
  readonly error = signal('');

  async link(dialog: HlmAlertDialog) {
    const task = this.selected();
    if (!task?.personId || !this.canResolve() || this.saving()) return;
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.post('/api/attendance/reconcile', {
          provisionalId: task.id,
          personId: task.personId,
        }),
      );
      
      toast.success('Attendance linked to ' + task.personName + '.');
      dialog.close();
      this.tasks.reload();
    } catch {
      this.error.set('Unable to verify the match. Refresh the queue and check the phone number.');
    } finally {
      this.saving.set(false);
    }
  }
}
