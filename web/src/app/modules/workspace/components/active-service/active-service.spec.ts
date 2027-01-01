import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActiveService } from './active-service';

describe('ActiveService', () => {
  let fixture: ComponentFixture<ActiveService>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActiveService],
    }).compileComponents();

    fixture = TestBed.createComponent(ActiveService);
  });

  it('displays the supplied service and updates when the input changes', () => {
    const service = {
      name: 'Midweek Service',
      date: '2026-12-09',
      dateLabel: 'Dec 9, 2026',
      time: '18:30',
      timeLabel: '6:30 PM',
    };
    const card = fixture.nativeElement as HTMLElement;

    fixture.componentRef.setInput('open', false);
    fixture.componentRef.setInput('service', service);
    fixture.detectChanges();

    expect(card.textContent).toContain('Check-in not open');
    expect(card.querySelector('.pulse-dot')).toBeNull();
    expect(card.querySelector('h3')?.textContent?.trim()).toBe('Midweek Service');
    expect(card.querySelector('time[datetime="2026-12-09"]')?.textContent?.trim()).toBe(
      'Dec 9, 2026',
    );
    expect(card.querySelector('time[datetime="18:30"]')?.textContent?.trim()).toBe('6:30 PM');

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('service', { ...service, name: 'Prayer Service' });
    fixture.detectChanges();

    expect(card.textContent).toContain('Check-in open');
    expect(card.querySelector('h3')?.textContent?.trim()).toBe('Prayer Service');
  });
});
