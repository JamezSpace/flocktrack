import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { concatMap, defer } from 'rxjs';
import { SessionService } from '../../platform/identity/services/session/session.service';

const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }

  const sessionService = inject(SessionService);

  return defer(async () => {
    const token = await sessionService.getIdToken();

    return token
      ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      })
      : req;
  }).pipe(concatMap(req => next(req)));
};

export { authInterceptor };