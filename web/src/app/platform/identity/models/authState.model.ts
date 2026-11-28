import { AuthStateEnum } from '../enums/authState.enum';
import { Identity } from './identity.model';

type AuthState =
  | { status: AuthStateEnum.INITIALIZING }
  | { status: AuthStateEnum.UNAUTHENTICATED }
  | { status: AuthStateEnum.HYDRATING_IDENTITY }
  | { status: AuthStateEnum.READY; identity: Identity }
  | { status: AuthStateEnum.ERROR; error: unknown };

export type { AuthState };