import { HttpErrorResponse } from '@angular/common/http';
import { mapSignInError } from './sign-in.error';
import { computed, effect, inject, Injectable, signal, untracked } from "@angular/core";
import { SessionStateEnum } from "../../enums/sessionState.enum";
import { AuthStateEnum } from "../../enums/authState.enum";
import { IdentityStateEnum } from "../../enums/identityState.enum";
import { AuthState } from "../../models/authState.model";
import { IdentityService } from "../identity/identity.service";
import { SessionService } from "../session/session.service";
import { IdentityState } from "../../models/identityState.model";

@Injectable({
     providedIn: 'root'
})
export class AuthService {
     private readonly sessionService = inject(SessionService);
     private readonly identityService = inject(IdentityService);

     private activeUid: string | null = null;
     private pendingIdentity?: Promise<IdentityState>;
     private readonly currentUid = computed(
          () => this.sessionService.user()?.uid ?? null
     );

     private readonly _isProcessing = signal(false);
     readonly isProcessing = this._isProcessing.asReadonly();

     constructor() {
          effect(() => {
               const uid = this.currentUid();

               untracked(() => {
                    void this.synchronizeIdentity(uid);
               });
          });
     }

     readonly state = computed<AuthState>(() => {
          const session = this.sessionService.state();
          const identityState = this.identityService.state();

          if (session.status === SessionStateEnum.INITIALIZING) {
               return { status: AuthStateEnum.INITIALIZING };
          }

          if (session.status === SessionStateEnum.ERROR) {
               return {
                    status: AuthStateEnum.ERROR,
                    error: session.error,
               };
          }

          if (session.status === SessionStateEnum.UNAUTHENTICATED) {
               return { status: AuthStateEnum.UNAUTHENTICATED };
          }

          if (identityState.status === IdentityStateEnum.ERROR) {
               return {
                    status: AuthStateEnum.ERROR,
                    error: identityState.error,
               };
          }

          if (identityState.status === IdentityStateEnum.LOADED) {
               if (identityState.identity.firebaseUid !== session.user.uid) {
                    return {
                         status: AuthStateEnum.ERROR,
                         error: new Error('Identity mismatch detected'),
                    };
               }

               return {
                    status: AuthStateEnum.READY,
                    identity: identityState.identity,
               };
          }

          return { status: AuthStateEnum.HYDRATING_IDENTITY };
     });

     readonly status = computed(() => this.state().status);

     readonly verificationRequired = computed(() => {
          const state = this.state();
          return state.status === AuthStateEnum.ERROR &&
               state.error instanceof HttpErrorResponse &&
               state.error.error?.code === 'EMAIL_VERIFICATION_REQUIRED';
     });

     readonly isReady = computed(
          () => this.status() === AuthStateEnum.READY
     );

     readonly isSettled = computed(
          () =>
               this.status() === AuthStateEnum.READY ||
               this.status() === AuthStateEnum.UNAUTHENTICATED ||
               this.status() === AuthStateEnum.ERROR
     );

     // prevents authentication operations from running simultaneously
     private async executeAuthOperation<T>(
          operation: () => Promise<T>
     ): Promise<T> {
          if (this._isProcessing()) {
               throw new Error('An authentication operation is already in progress');
          }

          this._isProcessing.set(true);

          try {
               return await operation();
          } finally {
               this._isProcessing.set(false);
          }
     }

     async initialize(): Promise<void> {
          const session = await this.sessionService.restoreSession();

          await this.synchronizeIdentity(
               session.status === SessionStateEnum.AUTHENTICATED
                    ? session.user.uid
                    : null
          );
     }

     async signIn(email: string, password: string, remember = false): Promise<void> {
          return this.executeAuthOperation(async () => {
               const user = await this.sessionService.signIn(email, password, remember)
                    .catch(mapSignInError);

               await this.synchronizeIdentity(user.uid);
          });
     }

     async signOut(): Promise<void> {
          return this.executeAuthOperation(async () => {
               await this.sessionService.signOut();

               await this.synchronizeIdentity(null);
          });
     }

     async refreshIdentity(): Promise<void> {
          const uid = this.currentUid();

          if (uid) {
               this.pendingIdentity = this.identityService.refreshIdentity(uid);

               await this.pendingIdentity;
          }
     }

     // this updates or clears identity when the user changes, avoiding duplicate requests
     private async synchronizeIdentity(uid: string | null): Promise<void> {
          if (uid === this.activeUid) {
               await this.pendingIdentity;
               return;
          }

          this.activeUid = uid;
          this.identityService.clearIdentity();

          this.pendingIdentity = uid
               ? this.identityService.loadIdentity(uid)
               : undefined;

          await this.pendingIdentity;
     }
}
