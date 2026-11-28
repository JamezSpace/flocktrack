import { computed, inject, Injectable } from "@angular/core";
import { SessionStateEnum } from "../../enums/sessionState.enum";
import { AuthStateEnum } from "../../enums/authState.enum";
import { IdentityStateEnum } from "../../enums/identityState.enum";
import { AuthState } from "../../models/authState.model";
import { IdentityService } from "../identity/identity.service";
import { SessionService } from "../session/session.service";

@Injectable({
     providedIn: 'root'
})
export class AuthService {
     private readonly sessionService = inject(SessionService);
     private readonly identityService = inject(IdentityService);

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

     readonly isReady = computed(
          () => this.status() === AuthStateEnum.READY
     );

     readonly isSettled = computed(
          () =>
               this.status() === AuthStateEnum.READY ||
               this.status() === AuthStateEnum.UNAUTHENTICATED ||
               this.status() === AuthStateEnum.ERROR
     );

     async initialize(): Promise<void> {
          this.identityService.clearIdentity();

          const session = await this.sessionService.restoreSession();

          if (session.status === SessionStateEnum.AUTHENTICATED) {
               await this.identityService.loadIdentity(session.user.uid);
          }
     }

     async signIn(email: string, password: string): Promise<void> {
          this.identityService.clearIdentity();

          const user = await this.sessionService.signIn(email, password);

          await this.identityService.loadIdentity(user.uid);
     }

     async signOut(): Promise<void> {
          this.identityService.clearIdentity();

          await this.sessionService.signOut();
     }

     async refreshIdentity(): Promise<void> {
          const user = this.sessionService.user();

          if (user) {
               await this.identityService.refreshIdentity(user.uid);
          }
     }
}
