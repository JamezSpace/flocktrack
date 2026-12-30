import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { workspaceRoutes } from '../../workspace.routes';
import { AttendanceService } from '../attendance/services/attendance.service';
import { AuthService } from '../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../platform/identity/enums/authState.enum';
import { stubLayoutApis } from '../../testing/stub-layout-apis';

describe('CheckIn', () => {
  stubLayoutApis();
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            state: () => ({
              status: AuthStateEnum.READY,
              identity: {
                firstName: 'Test',
                lastName: 'User',
                roles: [{ code: 'check_in_operator', name: 'Check-in Operator' }],
              },
            }),
          },
        },
        provideRouter([{ path: 'workspace', children: workspaceRoutes }]),
      ],
    });
  });

  it('opens with operator navigation and prepares for the next check-in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/workspace/check-in');
    const page = harness.routeNativeElement!;
    const input = page.querySelector('input')!;
    const attendance = TestBed.inject(AttendanceService);
    const before = attendance.activeService().checkedIn;
    expect(page.querySelector('hlm-sidebar')?.textContent).toContain('Check-in');
    expect(page.querySelector('hlm-sidebar')?.textContent).not.toContain('Attendance');
    expect(page.textContent).toContain(attendance.activeService().name);
    const search = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      harness.detectChanges();
    };
    search('sam');
    const action = page.querySelector<HTMLButtonElement>('[aria-label="Check in Samuel Mensah"]')!;
    action.focus();
    action.click();
    harness.detectChanges();
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(page.querySelector('app-check-in ul')).toBeNull();
    expect(page.querySelector('[role="status"]')?.textContent).toContain(
      'Samuel Mensah checked in',
    );
    search('FVCU-1041');
    expect(page.querySelector('app-check-in li')?.textContent).toContain('Checked in');
    expect(page.querySelector('app-check-in li button')).toBeNull();
    expect(page.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
    expect(attendance.activeService().checkedIn).toBe(before + 1);
    search('no match');
    expect(page.textContent).toContain('No matching active members');
    page.querySelector<HTMLButtonElement>('[aria-label="Clear search"]')!.click();
    harness.detectChanges();
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
  });
});
