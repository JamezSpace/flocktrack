import {
  HttpContext,
  HttpContextToken,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from './api-client';

describe('ApiClient', () => {
  let client: ApiClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([
            (request, next) => next(request.clone({ setHeaders: { 'X-Test-Interceptor': 'ran' } })),
          ]),
        ),
        provideHttpClientTesting(),
      ],
    });

    client = TestBed.inject(ApiClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('schedules a GET from reactive parameters and parses the latest response', async () => {
    const search = signal<string | undefined>(undefined);
    const results = TestBed.runInInjectionContext(() =>
      client.getResource(
        () => {
          const query = search();
          return query === undefined ? undefined : { url: '/api/example', params: { query } };
        },
        (response) => (response as { count: number }).count,
      ),
    );

    TestBed.tick();
    http.expectNone(() => true);
    expect(results.status()).toBe('idle');

    search.set('first');
    TestBed.tick();
    const first = http.expectOne({ method: 'GET', url: '/api/example?query=first' });

    search.set('latest');
    TestBed.tick();
    expect(first.cancelled).toBe(true);

    const latest = http.expectOne({ method: 'GET', url: '/api/example?query=latest' });
    expect(latest.request.body).toBeNull();
    expect(latest.request.headers.get('X-Test-Interceptor')).toBe('ran');
    latest.flush({ count: 2 });

    await TestBed.inject(ApplicationRef).whenStable();
    expect(results.value()).toBe(2);
  });

  it('sends explicit post, patch, and delete requests with JSON responses and options', async () => {
    const action = new HttpContextToken(() => '');
    const options = {
      headers: { 'X-Client': 'example' },
      params: { scope: 'test' },
      context: new HttpContext().set(action, 'write'),
    };
    const payload = { name: 'Example' };

    const create = client.post<{ id: string }>('/api/example', payload, options);
    http.expectNone(() => true);

    const created = firstValueFrom(create);
    const post = http.expectOne({ method: 'POST', url: '/api/example?scope=test' });
    expect(post.request.body).toEqual(payload);
    expect(post.request.headers.get('X-Client')).toBe('example');
    expect(post.request.headers.get('X-Test-Interceptor')).toBe('ran');
    expect(post.request.context.get(action)).toBe('write');
    post.flush({ id: '1' });

    const updated = firstValueFrom(
      client.patch<{ updated: boolean }>('/api/example/1', payload, options),
    );
    const patch = http.expectOne({ method: 'PATCH', url: '/api/example/1?scope=test' });
    expect(patch.request.body).toEqual(payload);
    patch.flush({ updated: true });

    const deleted = firstValueFrom(client.delete<{ deleted: boolean }>('/api/example/1', options));
    const remove = http.expectOne({ method: 'DELETE', url: '/api/example/1?scope=test' });
    expect(remove.request.body).toBeNull();
    remove.flush({ deleted: true });

    await expect(created).resolves.toEqual({ id: '1' });
    await expect(updated).resolves.toEqual({ updated: true });
    await expect(deleted).resolves.toEqual({ deleted: true });
  });
});
