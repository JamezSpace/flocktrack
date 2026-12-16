import { TestBed } from '@angular/core/testing';
import type { User } from 'firebase/auth';
import { FIREBASE_AUTH } from '../../../firebase/firebase.tokens';
import { SessionStateEnum } from '../../enums/sessionState.enum';
import { SessionService } from './session.service';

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
});
