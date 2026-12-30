import {
  HttpClient,
  httpResource,
  type HttpResourceRef,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { ApiGetRequest, ApiMutationOptions } from './models/api-request.model';


@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  // must be called within the consumer's injection context.
  getResource<T>(
    request: () => ApiGetRequest | undefined,
    parse?: (response: unknown) => T,
  ): HttpResourceRef<T | undefined> {
    return httpResource<T>(
      () => {
        const options = request();
        return options ? { ...options, method: 'GET' } : undefined;
      },
      { parse },
    );
  }

  get<T>(url: string): Observable<T> {
    return this.http.get<T>(url);
  }

  post<T>(url: string, body: unknown, options?: ApiMutationOptions): Observable<T> {
    return this.http.post<T>(url, body, options);
  }

  patch<T>(url: string, body: unknown, options?: ApiMutationOptions): Observable<T> {
    return this.http.patch<T>(url, body, options);
  }

  delete<T>(url: string, options?: ApiMutationOptions): Observable<T> {
    return this.http.delete<T>(url, options);
  }
}
