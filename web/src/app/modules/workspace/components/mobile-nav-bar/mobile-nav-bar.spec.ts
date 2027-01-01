import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { navigationFor } from '../../workspace-navigation';
import { MobileBottomNavComponent } from './mobile-nav-bar';

describe('MobileBottomNavComponent', () => {
  it('keeps Attendance active on service pages and links to the check-in action', async () => {
    TestBed.configureTestingModule({
      imports: [MobileBottomNavComponent],
      providers: [provideRouter([{ path: '**', children: [] }])],
    });
    const fixture = TestBed.createComponent(MobileBottomNavComponent);
    fixture.componentRef.setInput('items', navigationFor(['attendance.check_ins.read', 'attendance.check_ins.record']));
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/workspace/attendance/services/123/check-ins?filter=all');
    await fixture.whenStable();

    const nav: HTMLElement = fixture.nativeElement;
    const links = nav.querySelectorAll('a');
    expect(Array.from(links, (link) => link.textContent?.trim())).toEqual([
      'Overview',
      'Attendance',
      'Check-in',
      'My check-ins',
      'People',
      'Follow-up',
    ]);
    expect(links[2].getAttribute('href')).toBe('/workspace/check-in');
    expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1);
    expect(links[1].classList.contains('active')).toBe(true);

    await router.navigateByUrl('/workspace');
    await fixture.whenStable();
    expect(links[0].getAttribute('aria-current')).toBe('location');
    expect(links[1].hasAttribute('aria-current')).toBe(false);
  });
});
