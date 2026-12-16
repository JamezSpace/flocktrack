import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { stubLayoutApis } from '../../../../testing/stub-layout-apis';
import { People } from './people';

describe('People', () => {
  stubLayoutApis();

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

  it('adds a member with the selected classification and unit', async () => {
    const choose = async (id: string, label: string) => {
      document.getElementById(id)!.click();
      await fixture.whenStable();
      const options = document.querySelectorAll<HTMLElement>('hlm-select-item[role="option"]');
      const option = Array.from(options).find(item => item.textContent?.trim() === label);
      expect(option).toBeDefined();
      option!.click();
      await fixture.whenStable();
    };

    page.querySelector<HTMLButtonElement>('button[hlmSheetTrigger]')!.click();
    await fixture.whenStable();
    const form = document.querySelector<HTMLFormElement>('hlm-sheet-content form')!;
    for (const [field, value] of [['name', 'Ada Test'], ['phone', '08012345678']]) {
      const input = form.querySelector<HTMLInputElement>('#new-member-' + field)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    await choose('new-member-classification', 'Worker');
    await choose('new-member-unit', 'Media');
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    const row = Array.from(page.querySelectorAll('tbody tr')).find(
      item => item.textContent?.includes('Ada Test'),
    );
    expect(row?.textContent).toContain('Media');
    expect(row?.querySelector('[data-classification="Worker"]')).toBeTruthy();
  });

  it('keeps the pressed category in sync with the directory', () => {
    const group = page.querySelector('[aria-label="Member categories"]')!;
    const buttons = Array.from(group.querySelectorAll('button'));
    const pressed = () => buttons.filter(button => button.getAttribute('aria-pressed') === 'true');
    const initialRows = page.querySelector('tbody')!.textContent;
    expect(pressed()).toEqual([buttons[0]]);

    for (const [label, selector] of [
      ['Workers', '[data-classification="Worker"]'],
      ['Leaders', '[data-classification="Leader"]'],
      ['Inactive', '[data-status="Inactive"]'],
      ['All Members', ''],
    ]) {
      const button = buttons.find(item => item.textContent?.trim() === label)!;
      button.click();
      fixture.detectChanges();
      expect(pressed()).toEqual([button]);
      const rows = Array.from(page.querySelectorAll('tbody tr'));
      expect(rows.length).toBeGreaterThan(0);
      if (selector) expect(rows.every(row => row.querySelector(selector))).toBe(true);
    }
    expect(page.querySelector('tbody')!.textContent).toBe(initialRows);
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
