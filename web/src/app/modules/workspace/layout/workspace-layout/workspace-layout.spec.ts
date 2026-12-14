import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom } from 'rxjs';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { workspaceRoutes } from '../../workspace.routes';
import { WorkspaceLayout } from './workspace-layout';

describe('WorkspaceLayout', () => {
  stubLayoutApis();

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkspaceLayout],
      providers: [provideRouter([{ path: 'workspace', children: workspaceRoutes }])],
    }).compileComponents();
  });

  it('should create', async () => {
    const fixture = TestBed.createComponent(WorkspaceLayout);
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('opens the service register within the workspace from View all', async () => {
    const harness = await RouterTestingHarness.create('/workspace/attendance');
    await harness.fixture.whenStable();

    const router = TestBed.inject(Router);
    const navigated = firstValueFrom(
      router.events.pipe(filter((event) => event instanceof NavigationEnd)),
    );
    const viewAll =
      harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[hlmCardAction]');
    expect(viewAll).toBeTruthy();

    viewAll!.click();
    await navigated;
    await harness.fixture.whenStable();

    expect(router.url).toBe('/workspace/attendance/services/sunday-service/check-ins');
    const register = harness.routeNativeElement?.querySelector('main app-service-check-ins');
    expect(register).toBeTruthy();
    expect(register?.querySelector('input[aria-label="Search by member name"]')).toBeTruthy();
    expect(
      harness.routeNativeElement?.querySelector('a[aria-current="location"]')?.getAttribute('href'),
    ).toBe('/workspace/attendance');
  });
});
