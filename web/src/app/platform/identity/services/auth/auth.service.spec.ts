import { FirebaseError } from 'firebase/app';
import { SignInError } from './sign-in.error';
import { TestBed } from '@angular/core/testing';
import { AuthStateEnum } from '../../enums/authState.enum';
import { IdentityStateEnum } from '../../enums/identityState.enum';
import { SessionStateEnum } from '../../enums/sessionState.enum';
import { IdentityService } from '../identity/identity.service';
import { SessionService } from '../session/session.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  it.each([
    ['auth/invalid-credential', 'Incorrect email or password.'],
    ['auth/user-not-found', 'Incorrect email or password.'],
    ['auth/wrong-password', 'Incorrect email or password.'],
    ['auth/network-request-failed', 'Could not connect. Check your internet connection and try again.'],
    ['auth/too-many-requests', 'Too many sign-in attempts. Please try again later.'],
  ])('maps %s to a safe sign-in message', async (code, message) => {
    const session = {
      user: () => null,
      signIn: vi.fn().mockRejectedValue(new FirebaseError(code, 'Provider details')),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: session },
        { provide: IdentityService, useValue: {} },
      ],
    });

    const result = TestBed.inject(AuthService).signIn('test@example.org', 'secret');
    await expect(result).rejects.toBeInstanceOf(SignInError);
    await expect(result).rejects.toThrow(message);
  });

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
