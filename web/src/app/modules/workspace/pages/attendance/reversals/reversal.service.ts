import type { AttendanceCheckIn } from '../data/attendance-register';
import { computed, inject, Service } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../../../core/api/api-client';
import { AuthService } from '../../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../../platform/identity/enums/authState.enum';

const labels = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  DIRECT: 'Manager correction',
};
type Action = 'request' | 'approve' | 'reject' | 'reverse';
interface Reversal {
  entry?: Pick<AttendanceCheckIn, 'entryType' | 'lateReason'> & { personId: string | null };
  id: string;
  checkInId: string;
  occurrenceId: string;
  serviceName: string;
  attendeeName: string;
  recordedAt: string;
  recordedBy: string;
  recordedByName: string;
  initiatedBy: string;
  initiatedByName: string;
  initiatedAt: string;
  reason: string;
  status: keyof typeof labels;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
  isEffective: boolean;
  duplicateOf: string | null;
}
const endpoint = '/api/attendance/';

function reversalError(error: unknown) {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  if (status === 401 || status === 403) return 'You no longer have permission for this action.';
  if (status === 404 || status === 409)
    return 'This check-in or request has changed. Refresh and check its status.';
  if (status === 400) return 'Enter a valid reason of up to 1,000 characters.';
  return 'Could not confirm the operation. Refresh before trying again.';
}

@Service()
export class ReversalService {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthService);
  private readonly identity = computed(() => {
    const state = this.auth.state();
    return state.status === AuthStateEnum.READY ? state.identity : null;
  });
  readonly userId = computed(() => this.identity()?.id);
  readonly canRequest = computed(
    () => !!this.identity()?.permissions.includes('attendance.reversals.request_own'),
  );
  readonly canReview = computed(
    () => !!this.identity()?.permissions.includes('attendance.reversals.review'),
  );
  readonly canReadAll = computed(
    () => this.canReview() || !!this.identity()?.permissions.includes('attendance.reversals.read'),
  );
  readonly canReverse = computed(
    () => !!this.identity()?.permissions.includes('attendance.reversals.direct'),
  );
  readonly labels = labels;

  history(enabled: () => boolean, occurrenceId?: () => string | undefined) {
    return this.api.getResource<Reversal[]>(() => {
      if (!enabled() || !this.userId() || (!this.canRequest() && !this.canReadAll()))
        return undefined;
      const id = occurrenceId?.();
      if (occurrenceId && !id) return undefined;
      const url = endpoint + 'reversals';
      return id ? { url, params: { occurrenceId: id } } : { url };
    });
  }
  reviewQueue(enabled: () => boolean) {
    const requests = this.history(enabled);
    const pendingCount = computed(() =>
      requests.hasValue()
        ? requests.value().filter((row) => row.status === 'PENDING').length
        : null,
    );
    return { requests, pendingCount };
  }

  canDecide(item: Reversal) {
    return this.canReview() && item.status === 'PENDING' && item.initiatedBy !== this.userId();
  }
  submit(action: Action, id: string, reason: string) {
    const key = encodeURIComponent(id);
    const path =
      action === 'request'
        ? 'check-ins/' + key + '/reversal-requests'
        : action === 'reverse'
          ? 'check-ins/' + key + '/reverse'
          : 'reversals/' + key + '/' + action;
    return firstValueFrom(this.api.post<Reversal>(endpoint + path, { reason }));
  }
}
export { reversalError };
export type { Action, Reversal };
