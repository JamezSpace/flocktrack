import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { workspaceRoutes } from '../../workspace.routes';
import { AttendanceService } from '../attendance/services/attendance.service';
import { CheckIn } from './check-in';

describe('CheckIn', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'workspace', children: workspaceRoutes }])],
    });
  });

  it('opens without workspace navigation and prepares for the next check-in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/workspace/check-in', CheckIn);
    const page = harness.routeNativeElement!;
    const input = page.querySelector('input')!;
    const attendance = TestBed.inject(AttendanceService);
    const before = attendance.activeService().checkedIn;
    expect(page.querySelector('nav, app-mobile-nav-bar, hlm-sidebar')).toBeNull();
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
    expect(page.querySelector('ul')).toBeNull();
    expect(page.querySelector('[role="status"]')?.textContent).toContain(
      'Samuel Mensah checked in',
    );
    search('FVCU-1041');
    expect(page.querySelector('li')?.textContent).toContain('Checked in');
    expect(page.querySelector('li button')).toBeNull();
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
