import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MobileHeader } from './mobile-header';

@Component({
  imports: [MobileHeader],
  template: `
    <app-mobile-header [accountMenu]="menu" initials="AB" />
    <ng-template #menu><button role="menuitem">My profile</button></ng-template>
  `,
})
class HeaderHost {}

describe('MobileHeader', () => {
  it('links the brand to home and opens the supplied account menu', async () => {
    TestBed.configureTestingModule({ imports: [HeaderHost], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HeaderHost);
    await fixture.whenStable();
    const header: HTMLElement = fixture.nativeElement.querySelector('header');
    expect(header.querySelector('a')?.getAttribute('href')).toBe('/workspace');
    const trigger = header.querySelector('button')!;
    expect(trigger.textContent).toContain('AB');
    trigger.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.cdk-overlay-pane [role="menuitem"]')?.textContent).toBe('My profile');
  });
});
