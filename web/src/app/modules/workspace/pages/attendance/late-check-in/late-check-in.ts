import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideSearch } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { HlmTextareaImports } from '@spartan-ng/helm/textarea';
import { switchMap, timer } from 'rxjs';
import {
  ProvisionalFields,
  prefillContact,
  provisionalForm,
} from '../../check-in/provisional-fields';
import type { AttendanceServiceRegister, Candidate } from '../data/attendance-register';
import { AttendanceService } from '../services/attendance.service';

@Component({
  selector: 'app-late-check-in',
  imports: [
    NgIcon,
    HlmButtonImports,
    HlmSheetImports,
    HlmInputImports,
    HlmTextareaImports,
    HlmSpinnerImports,
    ProvisionalFields,
  ],
  viewProviders: [provideIcons({ lucidePlus, lucideSearch })],
  templateUrl: './late-check-in.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LateCheckIn {
  private readonly attendance = inject(AttendanceService);
  readonly service = input.required<AttendanceServiceRegister>();
  readonly recorded = output<void>();
  readonly stale = output<void>();
  protected readonly query = signal('');
  protected readonly selected = signal<Candidate | null>(null);
  protected readonly provisional = signal(false);
  protected readonly form = provisionalForm();
  protected readonly reason = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly context = signal<{ id: string; actor: string | undefined } | null>(null);
  protected readonly valid = computed(() => {
    const context = this.context();
    return (
      context &&
      context.id === this.service().id &&
      context.actor === this.attendance.recorder() &&
      this.service().closed &&
      this.attendance.canRecordLate()
    );
  });
  protected readonly matches = rxResource({
    params: () =>
      this.valid() && !this.selected() && !this.provisional() && this.query().trim()
        ? { id: this.service().id, query: this.query().trim() }
        : undefined,
    stream: ({ params }) =>
      timer(200).pipe(switchMap(() => this.attendance.searchLate(params.id, params.query))),
  });

  protected open(sheet: HlmSheet) {
    if (this.saving()) return;
    this.change();
    this.reason.set('');
    this.context.set({ id: this.service().id, actor: this.attendance.recorder() });
    sheet.open();
  }

  protected change() {
    this.query.set('');
    this.selected.set(null);
    this.provisional.set(false);
    this.error.set('');
  }

  protected addContact() {
    prefillContact(this.form, this.query().trim());
    this.provisional.set(true);
  }

  protected failure(error: unknown, searching = false) {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401 || error.status === 403)
        return 'You no longer have permission to record attendance.';
      if (error.status === 409)
        return error.error?.message || 'Attendance changed. Check the register before retrying.';
      if (error.status === 400) return 'Check the attendee details and reason.';
    }
    return searching
      ? 'Search failed. Please try again.'
      : 'Unable to confirm attendance. Refresh the register before retrying.';
  }

  protected async submit(sheet: HlmSheet) {
    const attendee = this.selected();
    const reason = this.reason().trim();
    if (!this.valid() || this.saving() || !reason || reason.length > 1000 || attendee?.checkedIn)
      return;
    if (!attendee) {
      if (!this.provisional()) return;
      this.form.markAllAsTouched();
      if (this.form.invalid) return;
    }
    const { firstName, lastName, phoneNumber } = this.form.getRawValue();
    const target = attendee
      ? { id: attendee.id, kind: attendee.kind }
      : {
          contact: {
            firstName: firstName.trim() || null,
            lastName: lastName.trim() || null,
            phoneNumber: phoneNumber.trim(),
          },
        };
    this.saving.set(true);
    this.error.set('');
    try {
      await this.attendance.recordLate(this.service().id, target, reason);
      sheet.close();
      toast.success('Attendance recorded.');
      this.recorded.emit();
    } catch (error) {
      const message = this.failure(error);
      if (
        error instanceof HttpErrorResponse &&
        (error.status === 400 ||
          (error.status === 409 && this.provisional() && message.includes('Phone number')))
      ) {
        this.error.set(message);
      } else {
        sheet.close();
        toast.error(message);
        this.stale.emit();
      }
    } finally {
      this.saving.set(false);
    }
  }
}
