import { TestBed } from '@angular/core/testing';
import { browserLocalPersistence, browserSessionPersistence, signInWithEmailAndPassword, type User, type UserCredential } from 'firebase/auth';
import { FIREBASE_AUTH } from '../../../firebase/firebase.tokens';
import { SessionStateEnum } from '../../enums/sessionState.enum';
import { SessionService } from './session.service';

vi.mock('firebase/auth', { spy: true });

describe('SessionService', () => {
  it('finishes initialization when Firebase reports a signed-out session', () => {
    const onAuthStateChanged = vi.fn((_listener: (user: User | null) => void) => vi.fn());
    TestBed.configureTestingModule({
      providers: [{ provide: FIREBASE_AUTH, useValue: { onAuthStateChanged } }],
    });

    const service = TestBed.inject(SessionService);
    expect(service.isInitializing()).toBe(true);
    const [notify] = onAuthStateChanged.mock.calls[0];
    notify(null);
    expect(service.status()).toBe(SessionStateEnum.UNAUTHENTICATED);
    expect(service.user()).toBeNull();
  });

  it.each([
    { remember: undefined, persistence: browserSessionPersistence },
    { remember: false, persistence: browserSessionPersistence },
    { remember: true, persistence: browserLocalPersistence },
  ])('sets Firebase persistence before signing in with remember=$remember', async ({ remember, persistence }) => {
    const auth = {
      onAuthStateChanged: () => vi.fn(),
      setPersistence: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: FIREBASE_AUTH, useValue: auth }],
    });

    const signIn = vi.mocked(signInWithEmailAndPassword).mockClear();
    signIn.mockResolvedValueOnce({ user: { uid: 'test' } } as UserCredential);

    await TestBed.inject(SessionService).signIn('test@example.org', 'password', remember);

    expect(auth.setPersistence).toHaveBeenCalledWith(persistence);
    expect(auth.setPersistence).toHaveBeenCalledBefore(signIn);
  });
});
