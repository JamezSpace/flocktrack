import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MobileBottomNavComponent } from './mobile-nav-bar';

describe('MobileBottomNavComponent', () => {
  it('keeps Attendance active on service pages and links to the check-in action', async () => {
    TestBed.configureTestingModule({
      imports: [MobileBottomNavComponent],
      providers: [provideRouter([{ path: '**', children: [] }])],
    });
    const fixture = TestBed.createComponent(MobileBottomNavComponent);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/workspace/attendance/services/123/check-ins?filter=all');
    await fixture.whenStable();

    const nav: HTMLElement = fixture.nativeElement;
    const links = nav.querySelectorAll('a');
    expect(Array.from(links, (link) => link.textContent?.trim())).toEqual([
      'Home',
      'Attendance',
      'Check-in',
      'People',
      'Follow-up',
    ]);
    expect(links[2].getAttribute('href')).toBe('/workspace/attendance#check-in');
    expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1);
    expect(links[1].classList.contains('active')).toBe(true);

    await router.navigateByUrl('/workspace');
    await fixture.whenStable();
    expect(links[0].getAttribute('aria-current')).toBe('location');
    expect(links[1].hasAttribute('aria-current')).toBe(false);
  });
});
