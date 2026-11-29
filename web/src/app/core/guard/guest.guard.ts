import { CanActivateFn, Router } from '@angular/router';
import { AuthStateEnum } from '../../platform/identity/enums/authState.enum';
import { inject } from '@angular/core';
import { AuthService } from '../../platform/identity/services/auth/auth.service';

export const guestGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  switch (auth.status()) {
    case AuthStateEnum.UNAUTHENTICATED:
      return true;

    case AuthStateEnum.READY:
      return router.createUrlTree(['/workspace']);

    case AuthStateEnum.ERROR:
      return router.createUrlTree(['/error']);

    default:
      return false;
  }
};
