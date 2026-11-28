import { IdentityStateEnum } from '../enums/identityState.enum';
import { Identity } from './identity.model';

type IdentityState =
  | { status: IdentityStateEnum.IDLE }
  | { status: IdentityStateEnum.LOADING }
  | { status: IdentityStateEnum.LOADED; identity: Identity }
  | { status: IdentityStateEnum.ERROR; error: unknown };

export type { IdentityState };