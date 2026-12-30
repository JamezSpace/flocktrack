import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideMail, lucidePlus, lucideSearch } from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmSelectImports } from '@spartan-ng/helm/select';
import { HlmSheetImports, type HlmSheet } from '@spartan-ng/helm/sheet';
import { HlmSpinnerImports } from '@spartan-ng/helm/spinner';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../../core/api/api-client';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { roleNames } from '../../workspace-navigation';

type Role = keyof typeof roleNames;
interface Invitation {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  roles: string[];
  deliveryStatus: 'PENDING' | 'SENT' | 'FAILED';
  accountStatus: 'pending' | 'active' | 'suspended' | 'deactivated';
}

const endpoint = '/api/identity/invitations';
const errors: Record<number, string> = {
  400: 'Check the name, email and assigned roles.',
  403: 'You do not have permission to perform this action.',
  409: 'An account or unresolved invitation already exists.',
};

@Component({
  selector: 'app-invitations',
  templateUrl: './invitations.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    NgIcon,
    HlmButtonImports,
    HlmInputImports,
    HlmSelectImports,
    HlmSheetImports,
    HlmSpinnerImports,
    HlmTableImports,
  ],
  viewProviders: [provideIcons({ lucideMail, lucidePlus, lucideSearch })],
})
export class Invitations {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthService);
  private readonly permissions = computed(() => {
    const state = this.auth.state();
    return state.status === AuthStateEnum.READY ? state.identity.permissions : [];
  });
  readonly canInvite = computed(() => this.permissions().includes('identity.users.invite'));
  readonly canResend = computed(() => this.permissions().includes('identity.invitations.resend'));
  readonly canRead = computed(() => this.permissions().includes('identity.invitations.read'));
  readonly list = this.api.getResource<Invitation[]>(() =>
    this.canRead() ? { url: endpoint } : undefined,
  );
  readonly query = signal('');
  readonly deliveryFilter = signal('');
  readonly message = signal('');
  readonly error = signal('');
  readonly pending = signal<{ id: string; email: string } | null>(null);
  readonly busy = signal('');
  readonly deliveryLabels = { PENDING: 'Pending', SENT: 'Sent', FAILED: 'Failed' };
  readonly roles = Object.keys(roleNames) as Role[];
  readonly names = roleNames;
  readonly form = new FormGroup({
    firstName: this.nameControl(),
    lastName: this.nameControl(),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(254)],
    }),
    roles: new FormControl<Role[]>([], { nonNullable: true, validators: Validators.required }),
  });

  readonly results = computed(() => {
    const term = this.query().trim().toLowerCase();
    if (!this.list.hasValue()) return [];
    return this.list
      .value()
      .filter(
        (row) =>
          (!this.deliveryFilter() || row.deliveryStatus === this.deliveryFilter()) &&
          [row.firstName + ' ' + row.lastName, row.email, ...row.roles].some((value) =>
            value.toLowerCase().includes(term),
          ),
      );
  });

  private nameControl() {
    return new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(100),
        (control) => (control.value.trim().length < 2 ? { short: true } : null),
      ],
    });
  }

  async send(sheet: HlmSheet) {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.busy.set('send');
    this.error.set('');
    this.message.set('');
    const input = this.form.getRawValue();
    try {
      const result = await firstValueFrom(
        this.api.post<{ status: 'ACCEPTED'; operationId: string } | { status: 'PROVISIONED' }>(
          endpoint,
          input,
        ),
      );
      if (result.status === 'ACCEPTED') {
        this.pending.set({ id: result.operationId, email: input.email });
      } else {
        this.message.set('Account created. Check the delivery status below.');
      }
      this.form.reset();
      sheet.close();
      this.list.reload();
    } catch (error) {
      const message = error instanceof HttpErrorResponse ? errors[error.status] : undefined;
      this.error.set(
        message ?? 'Could not confirm the invitation. Check the list before trying again.',
      );
    } finally {
      this.busy.set('');
    }
  }

  readonly operation = this.api.getResource<{ status: string }>(() => {
    const pending = this.pending();
    return pending && this.canRead() ? { url: endpoint + '/' + pending.id } : undefined;
  });

  async resend(row: Invitation) {
    if (this.busy()) return;
    this.busy.set(row.id);
    try {
      const result = await firstValueFrom(
        this.api.post<Pick<Invitation, 'deliveryStatus'>>(
          '/api/identity/users/' + row.userId + '/invitations/resend',
          {},
        ),
      );
      this.message.set(
        'New invitation for ' + row.email + ' • ' + this.deliveryLabels[result.deliveryStatus],
      );
      this.list.reload();
    } catch {
      this.message.set('Could not confirm the resend. Refresh the list before trying again.');
    } finally {
      this.busy.set('');
    }
  }
}
