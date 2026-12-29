import { HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { defer, finalize, Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
class ApiActivity {
  private readonly pending = signal(0);
  readonly count = this.pending.asReadonly();

  track<T>(request: () => Observable<T>) {
    return defer(() => {
      this.pending.update(count => count + 1);
      return request();
    }).pipe(finalize(() => this.pending.update(count => count - 1)));
  }
}

const loadingInterceptor: HttpInterceptorFn = (req, next) =>
  req.url.startsWith('/api/') ? inject(ApiActivity).track(() => next(req)) : next(req);

export { ApiActivity, loadingInterceptor };
