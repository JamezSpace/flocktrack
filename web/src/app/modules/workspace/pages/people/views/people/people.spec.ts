import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { People } from './people';

describe('People', () => {
  let fixture: ComponentFixture<People>;
  let page: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [People],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(People);
    await fixture.whenStable();
    page = fixture.nativeElement;
  });

  it('shows the first page and finds members by ID', () => {
    expect(page.querySelector('h1')?.textContent).toBe('People');
    expect(page.querySelectorAll('tbody tr')).toHaveLength(10);

    const search = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = 'fvcu-0842';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(page.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(page.querySelector('tbody')?.textContent).toContain('Oluwaseun Adeyemi');
  });

  it('resets pagination when switching to workers', () => {
    page.querySelector<HTMLButtonElement>('button[aria-label="Next page"]')!.click();
    fixture.detectChanges();
    expect(page.querySelector('footer [role="status"]')?.textContent).toContain('Showing 11');

    const categoryButtons = page.querySelectorAll<HTMLButtonElement>('button[aria-pressed]');
    Array.from(categoryButtons).find((button) => button.textContent?.trim() === 'Workers')!.click();
    fixture.detectChanges();

    const rows = Array.from(page.querySelectorAll('tbody tr'));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.querySelector('[data-classification="Worker"]'))).toBe(true);
    expect(page.querySelector('footer [role="status"]')?.textContent).toContain('Showing 1');
  });
});
