import { provideHttpClient } from '@angular/common/http';
import { activeAttendanceService } from '../../testing/attendance.fixture';
import { resource } from '@angular/core';
import { AttendanceService } from '../../pages/attendance/services/attendance.service';
import { environment } from '../../../../../environments/environment';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { signal } from '@angular/core';
import type { AuthState } from '../../../../platform/identity/models/authState.model';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom } from 'rxjs';
import { stubLayoutApis } from '../../testing/stub-layout-apis';
import { workspaceRoutes } from '../../workspace.routes';
import { WorkspaceLayout } from './workspace-layout';

describe('WorkspaceLayout', () => {
  stubLayoutApis();
  const state = signal<AuthState>({ status: AuthStateEnum.UNAUTHENTICATED });
  const signOut = vi.fn();
  const bypassAuth = environment.bypassAuth;

  afterEach(() => {
    environment.bypassAuth = bypassAuth;
    state.set({ status: AuthStateEnum.UNAUTHENTICATED });
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkspaceLayout],
      providers: [
        provideHttpClient(),
        {
          provide: AttendanceService,
          useValue: {
            createOverviewResource: () =>
              resource({
                loader: async () => ({
                  activeService: activeAttendanceService,
                  history: [],
                  sessions: [],
                  sessionsError: false,
                }),
              }),
            createRegisterResource: () => resource({ loader: async () => activeAttendanceService }),
            canListSessions: () => false,
            control: () => null,
          },
        },
        { provide: AuthService, useValue: { state, signOut } },
        provideRouter([{ path: 'workspace', children: workspaceRoutes }]),
      ],
    }).compileComponents();
  });

  it('replaces the preview account with the resolved identity', async () => {
    environment.bypassAuth = true;
    const fixture = TestBed.createComponent(WorkspaceLayout);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('james.samuel@example.com');

    state.set({
      status: AuthStateEnum.READY,
      identity: {
        id: '1',
        firebaseUid: 'uid',
        firstName: 'Ada',
        lastName: 'Bello',
        email: 'ada@example.org',
        permissions: ['identity.invitations.read'],
        roles: [{ id: '2', code: 'admin', name: 'Administrator' }],
      },
    });
    await fixture.whenStable();
    const footer = fixture.nativeElement.querySelector('hlm-sidebar-footer');
    expect(footer.textContent).toContain('Ada Bello');
    expect(footer.textContent).toContain('AB');
    expect(footer.textContent).toContain('Administrator');
    expect(fixture.nativeElement.textContent).toContain('Invitations');
    expect(fixture.nativeElement.textContent).not.toContain('Check-in');
    expect(footer.textContent).not.toContain('james.samuel@example.com');
  });

  it('collapses the desktop sidebar to icons and expands it again', async () => {
    const fixture = TestBed.createComponent(WorkspaceLayout);
    await fixture.whenStable();
    const sidebar = fixture.nativeElement.querySelector('#workspace-sidebar');
    const toggle = sidebar.querySelector('button[aria-controls="workspace-sidebar"]');

    toggle.click();
    await fixture.whenStable();
    expect(sidebar.dataset.collapsible).toBe('icon');
    expect(toggle.getAttribute('aria-label')).toBe('Expand sidebar');

    toggle.click();
    await fixture.whenStable();
    expect(sidebar.dataset.state).toBe('expanded');
    expect(toggle.getAttribute('aria-label')).toBe('Collapse sidebar');
  });

  it('requires confirmation before signing out', async () => {
    environment.bypassAuth = true;
    const fixture = TestBed.createComponent(WorkspaceLayout);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await fixture.whenStable();
    const openConfirmation = async () => {
      fixture.nativeElement.querySelector('hlm-sidebar-footer button').click();
      await fixture.whenStable();
      document
        .querySelector<HTMLButtonElement>(
          '[data-slot="dropdown-menu-item"][data-variant="destructive"]',
        )!
        .click();
      await fixture.whenStable();
      expect(document.querySelector('hlm-alert-dialog-content')?.textContent).toContain(
        'Sign out of FlockTrack?',
      );
    };

    await openConfirmation();
    document.querySelector<HTMLButtonElement>('[hlmAlertDialogCancel]')!.click();
    await vi.waitFor(() => expect(document.querySelector('hlm-alert-dialog-content')).toBeNull());
    expect(signOut).not.toHaveBeenCalled();

    await openConfirmation();
    document.querySelector<HTMLButtonElement>('[hlmAlertDialogAction]')!.click();
    await fixture.whenStable();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/auth/sign-in', { replaceUrl: true });
  });

  it('should create', async () => {
    const fixture = TestBed.createComponent(WorkspaceLayout);
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('opens the service register within the workspace from View all', async () => {
    environment.bypassAuth = true;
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

    expect(router.url).toBe('/workspace/attendance/services/weekly/check-ins');
    const register = harness.routeNativeElement?.querySelector('main app-service-check-ins');
    expect(register).toBeTruthy();
    expect(register?.querySelector('input[aria-label="Search by attendee name"]')).toBeTruthy();
    expect(
      harness.routeNativeElement?.querySelector('a[aria-current="location"]')?.getAttribute('href'),
    ).toBe('/workspace/attendance');
  });
});
