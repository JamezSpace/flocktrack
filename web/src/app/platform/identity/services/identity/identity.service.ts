import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { IdentityApi } from '../../api/identity.api';
import { IdentityState } from '../../models/identityState.model';
import { IdentityStateEnum } from '../../enums/identityState.enum';

@Injectable({
  providedIn: 'root',
})
export class IdentityService {
  private identityApi = inject(IdentityApi);

  private requestVersion = 0
  private _state = signal<IdentityState>({
    status: IdentityStateEnum.IDLE
  });

  readonly state = this._state.asReadonly();

  readonly identity = computed(() => {
    const state = this._state();

    return state.status === IdentityStateEnum.LOADED
      ? state.identity
      : null;
  });

  async loadIdentity(expectedUid: string) {
    const version = ++this.requestVersion;

    this._state.set({
      status: IdentityStateEnum.LOADING,
    });

    try {
      let identity;
      try {
        identity = await this.identityApi.get();
      } catch (error) {
        if (version !== this.requestVersion) return this.state();
        if (!(error instanceof HttpErrorResponse) || error.status !== 403 ||
            error.error?.code !== 'ACTIVATION_REQUIRED') throw error;

        await this.identityApi.activate();
        if (version !== this.requestVersion) return this.state();

        // Read the active profile once, including its current roles and permissions.
        identity = await this.identityApi.get();
      }

      if (version !== this.requestVersion) {
        return this.state();
      }

      if (identity.firebaseUid !== expectedUid) {
        throw new Error('Identity mismatch detected');
      }

      this._state.set({
        status: IdentityStateEnum.LOADED,
        identity,
      });

    } catch (error) {
      if (version === this.requestVersion) {
        this._state.set({
          status: IdentityStateEnum.ERROR,
          error,
        });
      }
    }

    return this.state();
  }

  refreshIdentity(expectedUid: string): Promise<IdentityState> {
    return this.loadIdentity(expectedUid);
  }

  clearIdentity(): void {
    ++this.requestVersion;

    this._state.set({
      status: IdentityStateEnum.IDLE,
    });
  }
}
