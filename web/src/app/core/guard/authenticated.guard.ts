import { CanActivateFn, Router } from '@angular/router';
import { AuthStateEnum } from '../../platform/identity/enums/authState.enum';
import { inject } from '@angular/core';
import { AuthService } from '../../platform/identity/services/auth/auth.service';

export const authenticatedGuard: CanActivateFn = (route, state) => {
   const auth = inject(AuthService);
  const router = inject(Router);

  switch (auth.status()) {
    case AuthStateEnum.READY:
      return true;

    case AuthStateEnum.UNAUTHENTICATED:
      return router.createUrlTree(['/auth/sign-in']);

    case  AuthStateEnum.ERROR:
      return router.createUrlTree(['/error']);

    default:
      return false;
  }
};
