import { TestBed } from '@angular/core/testing';
import { AuthStateEnum } from '../../enums/authState.enum';
import { IdentityStateEnum } from '../../enums/identityState.enum';
import { SessionStateEnum } from '../../enums/sessionState.enum';
import { IdentityService } from '../identity/identity.service';
import { SessionService } from '../session/session.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  it('reports an unauthenticated state when the session is signed out', () => {
    const session = {
      user: () => null,
      state: () => ({ status: SessionStateEnum.UNAUTHENTICATED }),
    };
    const identity = {
      state: () => ({ status: IdentityStateEnum.IDLE }),
      clearIdentity: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: session },
        { provide: IdentityService, useValue: identity },
      ],
    });

    expect(TestBed.inject(AuthService).state().status).toBe(AuthStateEnum.UNAUTHENTICATED);
  });
});
