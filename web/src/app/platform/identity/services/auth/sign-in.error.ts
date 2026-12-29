import { FirebaseError } from 'firebase/app';
import { AuthErrorCodes } from 'firebase/auth';

type SignInFailure = 'credentials' | 'email' | 'network' | 'rateLimit' | 'disabled';

class SignInError extends Error {
  constructor(readonly reason: SignInFailure, message: string) {
    super(message);
  }
}

function mapSignInError(error: unknown): never {
  if (!(error instanceof FirebaseError)) throw error;

  switch (error.code) {
    case AuthErrorCodes.INVALID_LOGIN_CREDENTIALS:
    case AuthErrorCodes.INVALID_PASSWORD:
    case AuthErrorCodes.USER_DELETED:
      throw new SignInError('credentials', 'Incorrect email or password.');
    case AuthErrorCodes.INVALID_EMAIL:
      throw new SignInError('email', 'Enter a valid email address.');
    case AuthErrorCodes.NETWORK_REQUEST_FAILED:
      throw new SignInError('network', 'Could not connect. Check your internet connection and try again.');
    case AuthErrorCodes.TOO_MANY_ATTEMPTS_TRY_LATER:
      throw new SignInError('rateLimit', 'Too many sign-in attempts. Please try again later.');
    case AuthErrorCodes.USER_DISABLED:
      throw new SignInError('disabled', 'This account is disabled. Contact your administrator.');
    default:
      throw error;
  }
}

export { SignInError, mapSignInError };
