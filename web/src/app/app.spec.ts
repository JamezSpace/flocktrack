import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { loadingInterceptor } from './core/interceptor/loading.interceptor';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

@Component({ template: 'Current page' })
class CurrentPage {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(withInterceptors([loadingInterceptor])), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('keeps the line visible until overlapping requests finish or are cancelled', () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpClient);
    const requests = TestBed.inject(HttpTestingController);
    const line = () => {
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('[role="progressbar"]');
    };

    expect(line()).toBeNull();
    http.get('/api/first').subscribe({ error: () => {} });
    const second = http.get('/api/second').subscribe();
    expect(line()).toBeTruthy();
    requests.expectOne('/api/first').flush(null, { status: 500, statusText: 'Error' });
    expect(line()).toBeTruthy();
    second.unsubscribe();
    expect(requests.expectOne('/api/second').cancelled).toBe(true);
    expect(line()).toBeNull();
    requests.verify();
  });

  it('keeps the current page visible during a delayed navigation', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    let release!: (allowed: boolean) => void;
    const pending = new Promise<boolean>(resolve => release = resolve);
    router.resetConfig([
      { path: 'current', component: CurrentPage },
      { path: 'next', component: CurrentPage, canActivate: [() => pending] },
    ]);
    fixture.detectChanges();
    await router.navigateByUrl('/current');
    const navigation = router.navigateByUrl('/next');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Current page');
    expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeTruthy();

    release(true);
    await navigation;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders the application router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });
});
